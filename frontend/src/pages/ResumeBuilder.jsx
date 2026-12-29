import { useEffect, useState } from "react";
import { Download, ExternalLink, Eye, Plus, Save, Trash2 } from "lucide-react";
import { useBlocker } from "react-router-dom";
import api from "../api/client";
import Spinner from "../components/Spinner";
import { useToast } from "../context/ToastContext";

const profileFields = [
  ["name", "Name"],
  ["headline", "Headline"],
  ["email", "Email", "email"],
  ["phone", "Phone", "tel"],
  ["location", "Location"]
];

const sections = {
  experience: {
    title: "Experience",
    noun: "experience",
    fields: [["title", "Title"], ["organization", "Organization"], ["location", "Location"], ["start", "Start"], ["end", "End"]],
    bullets: true
  },
  education: {
    title: "Education",
    noun: "education",
    fields: [["degree", "Degree"], ["institution", "Institution"], ["start", "Start"], ["end", "End"], ["details", "Details"]]
  },
  projects: {
    title: "Projects",
    noun: "project",
    fields: [["name", "Project name"], ["link", "Project link"]],
    bullets: true
  }
};

const failures = {
  save: "Could not save your resume",
  preview: "Could not preview the LaTeX",
  tex: "Could not download the .tex file",
  pdf: "Could not create the PDF"
};

// The form holds the raw typed text; lists are split only when a request is built.
const toEntry = (section, entry = {}) => ({
  key: crypto.randomUUID(),
  ...Object.fromEntries(sections[section].fields.map(([name]) => [name, entry[name] ?? ""])),
  ...(sections[section].bullets && { bullets: (entry.bullets || []).join("\n") })
});

const toForm = (draft, templates) => {
  const content = draft.content || {};
  return {
    template: draft.template || templates[0]?.id || "",
    ...Object.fromEntries([...profileFields.map(([name]) => name), "summary"].map((name) => [name, content[name] ?? ""])),
    links: (content.links || []).join("\n"),
    skills: (content.skills || []).join(", "),
    ...Object.fromEntries(
      Object.keys(sections).map((section) => [section, (content[section] || []).map((entry) => toEntry(section, entry || {}))])
    )
  };
};

const split = (text, separator = "\n") => text.split(separator).map((item) => item.trim()).filter(Boolean);

// Blank entries are sent too, so that "Experience 2" in an error is the one numbered 2 here. The export skips them.
const toEntries = (entries) =>
  entries.map(({ key, ...entry }) => ("bullets" in entry ? { ...entry, bullets: split(entry.bullets) } : entry));

const toRequest = ({ template, links, skills, experience, education, projects, ...text }) => ({
  template,
  content: {
    ...text,
    links: split(links),
    skills: split(skills, /[,\n]/),
    experience: toEntries(experience),
    education: toEntries(education),
    projects: toEntries(projects)
  }
});

// With responseType "blob" the JSON error body arrives as a Blob too.
const readError = async (error, fallback) => {
  let body = error.response?.data;
  if (body instanceof Blob) {
    try {
      body = JSON.parse(await body.text());
    } catch {
      body = null;
    }
  }
  return body?.message || fallback;
};

const download = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

function Field({ label, value, onChange, type = "text", rows }) {
  const Control = rows ? "textarea" : "input";
  return (
    <label className="block min-w-0">
      <span className="text-sm text-slate-300">{label}</span>
      <Control
        className="field mt-2"
        type={rows ? undefined : type}
        rows={rows}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export default function ResumeBuilder() {
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(null);
  const [options, setOptions] = useState({ templates: [], pdfEnabled: false });
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const { notify } = useToast();
  // Every edit creates a new form object, so identity tells us what is saved or previewed.
  const dirty = form !== saved;

  useEffect(() => {
    let active = true;
    setLoadError("");
    api.get("/resume-builder")
      .then(({ data }) => {
        if (!active) return;
        const loaded = toForm(data.draft, data.templates);
        setOptions({ templates: data.templates, pdfEnabled: data.pdfEnabled });
        setForm(loaded);
        setSaved(loaded);
      })
      .catch((requestError) => {
        if (active) setLoadError(requestError.response?.data?.message || "Could not load the resume builder");
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Without a token the user has already confirmed in the logout button.
  const blocker = useBlocker(() => dirty && Boolean(localStorage.getItem("hiresense_token")));
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm("Leave this page and discard your unsaved changes?")) blocker.proceed();
    else blocker.reset();
  }, [blocker]);

  if (loadError) {
    return (
      <div className="panel">
        <p role="alert" className="text-coral">{loadError}</p>
        <button type="button" className="btn-secondary mt-4" onClick={() => setAttempt((count) => count + 1)}>
          Retry
        </button>
      </div>
    );
  }
  if (!form) return <Spinner />;

  const set = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  const setEntries = (section, update) => setForm((current) => ({ ...current, [section]: update(current[section]) }));

  const run = async (action) => {
    const snapshot = form;
    setBusy(action);
    setError("");
    try {
      if (action === "save") {
        await api.put("/resume-builder", toRequest(snapshot));
        setSaved(snapshot);
        notify("Resume saved");
      } else {
        const kind = action === "pdf" ? "pdf" : "tex";
        const { data } = await api.post(`/resume-builder/${kind}`, toRequest(snapshot), { responseType: "blob" });
        if (action === "preview") setPreview({ form: snapshot, tex: await data.text() });
        else download(data, `resume.${kind}`);
      }
    } catch (requestError) {
      setError(await readError(requestError, failures[action]));
    } finally {
      setBusy("");
    }
  };

  const template = options.templates.find((item) => item.id === form.template);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section className="panel">
        <p className="text-sm text-cyan">Resume builder</p>
        <h2 className="mt-1 text-3xl font-semibold">Build a LaTeX resume</h2>
        <label className="mt-5 block">
          <span className="text-sm text-slate-300">Template</span>
          <select
            className="field mt-2"
            aria-describedby="template-description"
            value={form.template}
            onChange={(event) => set("template", event.target.value)}
          >
            {options.templates.map((item) => (
              <option className="text-slate-900" key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
        <p id="template-description" className="mt-2 text-sm text-slate-400">{template?.description}</p>
      </section>

      <section className="panel space-y-4">
        <h3 className="text-xl font-semibold">Profile</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          {profileFields.map(([name, label, type]) => (
            <Field key={name} label={label} type={type} value={form[name]} onChange={(value) => set(name, value)} />
          ))}
        </div>
        <Field label="Links (one per line)" rows={3} value={form.links} onChange={(value) => set("links", value)} />
        <Field label="Summary" rows={4} value={form.summary} onChange={(value) => set("summary", value)} />
        <Field label="Skills (comma separated)" rows={3} value={form.skills} onChange={(value) => set("skills", value)} />
      </section>

      {Object.entries(sections).map(([section, { title, noun, fields, bullets }]) => (
        <section key={section} className="panel space-y-4">
          <h3 className="text-xl font-semibold">{title}</h3>
          {form[section].map((entry, index) => {
            const update = (name, value) =>
              setEntries(section, (entries) => entries.map((item) => (item.key === entry.key ? { ...item, [name]: value } : item)));
            return (
              <fieldset key={entry.key} className="min-w-0 space-y-4 rounded-md border border-white/10 p-4">
                <legend className="px-1 text-sm font-medium capitalize text-slate-200">{noun} {index + 1}</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  {fields.map(([name, label]) => (
                    <Field key={name} label={label} value={entry[name]} onChange={(value) => update(name, value)} />
                  ))}
                </div>
                {bullets && (
                  <Field label="Bullets (one per line)" rows={4} value={entry.bullets} onChange={(value) => update("bullets", value)} />
                )}
                <button
                  type="button"
                  className="btn-secondary"
                  aria-label={`Remove ${noun} ${index + 1}`}
                  onClick={() => setEntries(section, (entries) => entries.filter((item) => item.key !== entry.key))}
                >
                  <Trash2 size={16} /> Remove
                </button>
              </fieldset>
            );
          })}
          <button type="button" className="btn-secondary" onClick={() => setEntries(section, (entries) => [...entries, toEntry(section)])}>
            <Plus size={16} /> Add {noun}
          </button>
        </section>
      ))}

      <section className="panel space-y-4">
        <p className="text-sm text-slate-400">{dirty ? "You have unsaved changes." : "No unsaved changes."}</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn-primary disabled:opacity-50" disabled={Boolean(busy)} onClick={() => run("save")}>
            <Save size={16} /> {busy === "save" ? "Saving..." : "Save"}
          </button>
          <button type="button" className="btn-secondary disabled:opacity-50" disabled={Boolean(busy)} onClick={() => run("preview")}>
            <Eye size={16} /> {busy === "preview" ? "Loading preview..." : "Preview LaTeX"}
          </button>
          <button type="button" className="btn-secondary disabled:opacity-50" disabled={Boolean(busy)} onClick={() => run("tex")}>
            <Download size={16} /> {busy === "tex" ? "Preparing .tex..." : "Download .tex"}
          </button>
          <button
            type="button"
            className="btn-secondary disabled:opacity-50"
            disabled={Boolean(busy) || !options.pdfEnabled}
            aria-describedby={options.pdfEnabled ? undefined : "pdf-disabled"}
            onClick={() => run("pdf")}
          >
            <Download size={16} /> {busy === "pdf" ? "Compiling PDF..." : "Download PDF"}
          </button>
        </div>
        {!options.pdfEnabled && (
          <p id="pdf-disabled" className="text-sm text-slate-400">
            PDF export is not enabled on this server. Select Preview LaTeX, then open it in Overleaf to get a PDF, or compile the .tex file yourself.
          </p>
        )}
        {error && (
          <p role="alert" className="break-words rounded-md border border-coral/20 bg-coral/5 p-3 text-sm text-coral">{error}</p>
        )}
        {preview && (preview.form === form ? (
          <>
            <pre tabIndex={0} aria-label="LaTeX preview" className="focus-ring max-h-96 overflow-auto rounded-md border border-white/10 bg-black/30 p-4 text-xs leading-5 text-slate-200">
              {preview.tex}
            </pre>
            <form action="https://www.overleaf.com/docs" method="post" target="_blank" rel="noopener noreferrer">
              <input type="hidden" name="snip" value={preview.tex} />
              <input type="hidden" name="engine" value="pdflatex" />
              <button type="submit" className="btn-secondary" aria-describedby="overleaf-note">
                <ExternalLink size={16} /> Open in Overleaf
              </button>
              <p id="overleaf-note" className="mt-2 text-sm text-slate-400">
                Sends the resume shown above to overleaf.com, where you can edit it and download a PDF. Needs an Overleaf account.
              </p>
            </form>
          </>
        ) : (
          <p role="status" className="text-sm text-amber-200">Preview is out of date. Select Preview LaTeX again.</p>
        ))}
      </section>
    </div>
  );
}
