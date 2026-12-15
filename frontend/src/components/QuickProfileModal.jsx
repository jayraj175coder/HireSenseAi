import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { roles } from "../data/roles";
import api from "../api/client";

export default function QuickProfileModal({ onClose }) {
  const { user, updateProfile } = useAuth();
  const { notify } = useToast();
  const [name, setName] = useState(user?.name || "Priyanka");
  const [targetRole, setTargetRole] = useState(user?.targetRole || "Full Stack Developer");
  const [resumes, setResumes] = useState([]);
  const [loadingResumes, setLoadingResumes] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/resumes")
      .then(({ data }) => setResumes(data.resumes))
      .catch((error) => {
        notify(error.response?.data?.message || "Could not load your resumes", "error");
      })
      .finally(() => setLoadingResumes(false));
  }, [notify]);

  const save = async (event) => {
    event.preventDefault();
    const displayName = name.trim();
    if (displayName.length < 2) {
      notify("Name must be at least 2 characters", "error");
      return;
    }

    setSaving(true);
    try {
      await updateProfile({ name: displayName, targetRole });
      notify("Profile updated");
      onClose();
    } catch (error) {
      notify(error.response?.data?.message || "Could not update your profile", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close profile dialog"
        onClick={onClose}
        className="absolute inset-0 bg-black/70"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-profile-title"
        className="relative z-10 w-full max-w-lg rounded-xl border border-white/10 bg-slate-900 p-6 shadow-2xl"
      >
        <h2 id="quick-profile-title" className="text-xl font-semibold">Profile</h2>
        <p className="mt-1 text-sm text-slate-400">Update your profile and review your resumes.</p>

        <form className="mt-5 space-y-4" onSubmit={save}>
          <label className="block">
            <span className="text-sm text-slate-300">Display name</span>
            <input
              className="field mt-2"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              required
            />
          </label>

          <label className="block">
            <span className="text-sm text-slate-300">Default target role</span>
            <select
              className="field mt-2"
              value={targetRole}
              onChange={(event) => setTargetRole(event.target.value)}
            >      
              {roles.map((role) => <option className="text-slate-900" key ={role} value={role}>{role}</option>)}
            </select>
          </label>

          <div>
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-200">Your resumes</p>
              <Link to="/resumes" onClick={onClose} className="text-sm text-cyan hover:text-white">
                Manage resumes
              </Link>
            </div>
            <div className="mt-2 max-h-32 space-y-2 overflow-y-auto rounded-md border border-white/10 bg-white/[0.03] p-3">
              {loadingResumes ? (
                <p className="text-sm text-slate-500">Loading resumes...</p>
              ) : resumes.length ? (
                resumes.map((resume) => (
                  <p key={resume._id} className="truncate text-sm text-slate-300">{resume.originalName}</p>
                ))
              ) : (
                <p className="text-sm text-slate-500">No resumes uploaded yet.</p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
