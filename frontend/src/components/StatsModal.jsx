import React, { useEffect, useState } from 'react';
import { getDeviceStatsApi } from '../utils/api.js';
import { getDeviceId } from '../utils/deviceId.js';
import { Award, BarChart3, X, CheckCircle2, XCircle, Clock } from 'lucide-react';

export default function StatsModal({ isOpen, onClose }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    const deviceId = getDeviceId();
    setLoading(true);
    getDeviceStatsApi(deviceId)
      .then(res => setStats(res))
      .catch(err => console.error('Failed to load stats:', err))
      .finally(() => setLoading(false));
  }, [isOpen]);

  if (!isOpen) return null;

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
          <Award size={18} className="text-[#FF3DCB]" />
          <h2 className="text-base font-bold text-gray-100">Practice History & Analytics</h2>
        </div>
        <p className="text-xs text-gray-400 mb-5">
          Local device learning progress aur common mistake patterns.
        </p>

        {loading ? (
          <div className="py-10 flex flex-col items-center justify-center">
            <div className="w-8 h-8 border-2 border-[#FF3DCB]/30 border-t-[#FF3DCB] rounded-full animate-spin mb-2" />
            <p className="text-xs text-gray-400">Stats calculate ho rahe hain...</p>
          </div>
        ) : stats ? (
          <div className="space-y-4">
            {/* Top Metric Cards */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-[#181822] p-3 rounded-xl border border-[#282836]">
                <div className="text-xl font-bold font-mono text-[#00E676]">{stats.accuracy}%</div>
                <div className="text-[10px] text-gray-400 uppercase tracking-wider">Accuracy</div>
              </div>
              <div className="bg-[#181822] p-3 rounded-xl border border-[#282836]">
                <div className="text-xl font-bold font-mono text-[#C6FF3D]">{stats.totalAttempts}</div>
                <div className="text-[10px] text-gray-400 uppercase tracking-wider">Attempts</div>
              </div>
              <div className="bg-[#181822] p-3 rounded-xl border border-[#282836]">
                <div className="text-xl font-bold font-mono text-gray-200">{stats.totalLines}</div>
                <div className="text-[10px] text-gray-400 uppercase tracking-wider">Lines Written</div>
              </div>
            </div>

            {/* Mistake Pattern Breakdown */}
            <div className="bg-[#181822] p-4 rounded-xl border border-[#282836]">
              <h4 className="text-xs font-semibold text-gray-300 mb-3 flex items-center gap-1.5">
                <BarChart3 size={14} className="text-[#FF2D55]" />
                <span>Common Mistake Frequency</span>
              </h4>

              {Object.keys(stats.mistakePatterns || {}).length === 0 ? (
                <p className="text-xs text-gray-500 italic text-center py-2">
                  Abhi tak koi galti record nahi hui! Badhiya kaam.
                </p>
              ) : (
                <div className="space-y-2">
                  {Object.entries(stats.mistakePatterns).map(([type, count]) => {
                    const pct = Math.round((count / (stats.incorrectLines || 1)) * 100);
                    return (
                      <div key={type} className="text-xs">
                        <div className="flex justify-between text-gray-300 mb-1">
                          <span className="capitalize">{type}</span>
                          <span className="font-mono text-gray-400">{count} bar ({pct}%)</span>
                        </div>
                        <div className="w-full h-1.5 bg-[#0B0B10] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#FF2D55] rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Recent Attempts */}
            {stats.recentAttempts && stats.recentAttempts.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-gray-400 mb-2 flex items-center gap-1">
                  <Clock size={12} />
                  <span>Pichle Attempts</span>
                </h4>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {stats.recentAttempts.map(att => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between p-2 rounded-lg bg-[#181822] border border-[#282836] text-xs font-mono"
                    >
                      <span className="text-[#C6FF3D] truncate max-w-[180px]">{att.problem_latex}</span>
                      <span className="text-gray-400 text-[10px] uppercase">{att.topic}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}

        <button
          onClick={onClose}
          className="w-full mt-5 py-2 rounded-xl bg-[#1B1B24] border border-[#282836] text-gray-300 hover:text-white text-xs font-semibold transition-colors"
        >
          Band Karo (Close)
        </button>
      </div>
    </div>
  );
}
