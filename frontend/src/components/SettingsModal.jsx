import React, { useState, useEffect } from 'react';
import { Key, Check, AlertCircle, ExternalLink, X, ShieldCheck, Loader2 } from 'lucide-react';

export default function SettingsModal({ isOpen, onClose, onKeyUpdated }) {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Fetch status on open
  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/config/status')
      .then(res => res.json())
      .then(d => {
        if (d.success) setStatus(d.data);
      })
      .catch(() => {});
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSaveKey = async () => {
    if (!apiKeyInput.trim()) return;
    try {
      setLoading(true);
      setErrorMsg('');
      setSuccessMsg('');

      const res = await fetch('/api/config/key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKeyInput.trim() })
      });
      const data = await res.json();

      if (!data.success) {
        throw new Error(data.error || 'Failed to save API key');
      }

      setSuccessMsg('API Key successfully verified and saved!');
      setApiKeyInput('');
      setStatus(prev => ({ ...prev, hasGeminiKey: true }));
      onKeyUpdated?.();
      setTimeout(() => {
        setSuccessMsg('');
      }, 3000);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="bg-[#13131A] border border-[#282836] rounded-2xl w-full max-w-md p-6 shadow-2xl relative select-none">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-100 p-1 rounded-lg hover:bg-white/5"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-2 mb-1">
          <Key size={18} className="text-[#C6FF3D]" />
          <h2 className="text-base font-bold text-gray-100">Settings & AI Setup</h2>
        </div>
        <p className="text-xs text-gray-400 mb-5">
          Google AI Studio (Gemini Vision) API Key configure karein.
        </p>

        {/* Current Key Status Card */}
        <div className="p-3.5 bg-[#181822] border border-[#282836] rounded-xl mb-4 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-gray-400">Gemini Vision AI</span>
            <div className="flex items-center gap-2 mt-0.5">
              {status?.hasGeminiKey ? (
                <>
                  <ShieldCheck size={16} className="text-[#00E676]" />
                  <span className="text-xs font-semibold text-[#00E676]">Connected & Active</span>
                </>
              ) : (
                <>
                  <AlertCircle size={16} className="text-amber-400" />
                  <span className="text-xs font-semibold text-amber-400">Offline Mock Mode (No Key)</span>
                </>
              )}
            </div>
          </div>

          <a
            href="https://aistudio.google.com/app/apikey"
            target="_blank"
            rel="noreferrer"
            className="text-[11px] text-[#C6FF3D] hover:underline flex items-center gap-1 bg-[#C6FF3D]/10 px-2 py-1 rounded"
          >
            <span>Free Key Lein</span>
            <ExternalLink size={10} />
          </a>
        </div>

        {/* Success or Error messages */}
        {successMsg && (
          <div className="mb-4 p-2.5 rounded-lg bg-[#00E676]/10 border border-[#00E676]/40 text-[#00E676] text-xs flex items-center gap-1.5">
            <Check size={14} />
            <span>{successMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 p-2.5 rounded-lg bg-red-500/10 border border-red-500/40 text-red-400 text-xs flex items-center gap-1.5">
            <AlertCircle size={14} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Input for API Key */}
        <div className="mb-5">
          <label className="block text-xs font-semibold text-gray-300 mb-1.5">
            Gemini API Key paste karein:
          </label>
          <div className="flex gap-2">
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="AIzaSy..."
              className="flex-1 bg-[#0B0B10] border border-[#282836] focus:border-[#C6FF3D] rounded-xl px-3 py-2 text-xs font-mono text-gray-100 focus:outline-none"
            />
            <button
              onClick={handleSaveKey}
              disabled={loading || !apiKeyInput.trim()}
              className="px-4 py-2 rounded-xl bg-[#C6FF3D] hover:bg-[#b0f025] disabled:opacity-40 text-black text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md"
            >
              {loading ? <Loader2 size={13} className="animate-spin" /> : <span>Verify & Save</span>}
            </button>
          </div>
          <p className="text-[10px] text-gray-500 mt-1.5">
            Key sirf local backend mein store hoti hai, kabhi public bundle mein nahi jati.
          </p>
        </div>

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-[#1B1B24] border border-[#282836] hover:text-white text-gray-300 text-xs font-semibold transition-colors"
        >
          Close
        </button>
      </div>
    </div>
  );
}
