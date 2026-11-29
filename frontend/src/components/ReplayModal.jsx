import React, { useState } from 'react';
import { Play, Disc, Download, Upload, X, Check } from 'lucide-react';

export default function ReplayModal({
  isOpen,
  onClose,
  isRecording,
  onStartRecord,
  onStopRecord,
  recordedData,
  onPlayReplay
}) {
  const [importedJson, setImportedJson] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  if (!isOpen) return null;

  const handleDownload = () => {
    if (!recordedData || recordedData.length === 0) return;
    const blob = new Blob([JSON.stringify(recordedData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `airmath_landmarks_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target.result);
        onPlayReplay(parsed);
        setSuccessMsg('Replay loaded successfully!');
        setTimeout(() => setSuccessMsg(''), 2500);
      } catch (err) {
        alert('Invalid JSON file format: ' + err.message);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="bg-[#13131A] border border-[#282836] rounded-2xl w-full max-w-md p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-100 p-1 rounded-lg hover:bg-white/5"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-2 mb-1">
          <Disc size={18} className="text-[#FF3DCB]" />
          <h2 className="text-base font-bold text-gray-100">Record & Replay Gestures</h2>
        </div>
        <p className="text-xs text-gray-400 mb-5">
          Presentation backup & deterministic testing ke liye landmarks record/replay karo.
        </p>

        {successMsg && (
          <div className="mb-4 p-2.5 rounded-lg bg-[#00E676]/10 border border-[#00E676]/30 text-[#00E676] text-xs flex items-center gap-1.5">
            <Check size={14} />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="space-y-4">
          {/* Record Control */}
          <div className="p-4 bg-[#181822] border border-[#282836] rounded-xl flex items-center justify-between">
            <div>
              <h4 className="text-xs font-semibold text-gray-200">Live Recording</h4>
              <p className="text-[11px] text-gray-400">
                {isRecording ? 'Haath ke movements capture ho rahe hain...' : `${recordedData?.length || 0} frames saved`}
              </p>
            </div>
            {isRecording ? (
              <button
                onClick={onStopRecord}
                className="px-3 py-1.5 rounded-lg bg-red-500 hover:bg-red-600 text-white text-xs font-semibold animate-pulse"
              >
                Stop Record
              </button>
            ) : (
              <button
                onClick={onStartRecord}
                className="px-3 py-1.5 rounded-lg bg-[#FF3DCB] hover:bg-[#e030b1] text-black text-xs font-semibold flex items-center gap-1.5"
              >
                <Disc size={13} />
                <span>Start</span>
              </button>
            )}
          </div>

          {/* Export / Download */}
          {recordedData && recordedData.length > 0 && (
            <button
              onClick={handleDownload}
              className="w-full py-2.5 rounded-xl bg-[#1B1B24] border border-[#282836] hover:border-gray-500 text-gray-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Download size={14} />
              <span>Download Landmarks JSON ({recordedData.length} frames)</span>
            </button>
          )}

          {/* Play Stored Replay */}
          {recordedData && recordedData.length > 0 && !isRecording && (
            <button
              onClick={() => onPlayReplay(recordedData)}
              className="w-full py-2.5 rounded-xl bg-[#C6FF3D] hover:bg-[#b0f025] text-black text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Play size={14} />
              <span>Play Recorded Gesture Demo</span>
            </button>
          )}

          {/* File Upload Fallback */}
          <div className="p-3 bg-[#181822] border border-[#282836] rounded-xl text-center">
            <p className="text-xs text-gray-400 mb-2">Ya pre-recorded JSON file upload karo:</p>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#282836] hover:bg-[#323244] text-gray-200 text-xs cursor-pointer">
              <Upload size={13} />
              <span>Choose JSON file</span>
              <input type="file" accept=".json" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full mt-5 py-2 rounded-xl bg-[#1B1B24] border border-[#282836] text-gray-300 text-xs font-semibold hover:text-white"
        >
          Close
        </button>
      </div>
    </div>
  );
}
