import React from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { StatutoryComplianceAlert } from '../lib/statutoryCompliance';

interface StatutoryAlertsBannerProps {
  alerts: StatutoryComplianceAlert[];
  scopeLabel: string;
  onDrilldown?: (targetView: StatutoryComplianceAlert['targetView']) => void;
}

export const StatutoryAlertsBanner: React.FC<StatutoryAlertsBannerProps> = ({
  alerts,
  scopeLabel,
  onDrilldown,
}) => {
  if (alerts.length === 0) {
    return (
      <div
        data-testid="statutory-alerts-banner"
        className="bg-white border border-bo rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs"
      >
        <div className="flex items-center gap-2 text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            <strong>Statutory 60 / 20 / 20 Compliance Balanced</strong> · {scopeLabel} meets Community Project, 5% Disaster Reserve, Empowerment, and Bursary guidelines.
          </span>
        </div>
      </div>
    );
  }

  const criticalCount = alerts.filter((a) => a.severity === 'critical').length;
  const warningCount = alerts.filter((a) => a.severity === 'warning').length;

  return (
    <section
      data-testid="statutory-alerts-banner"
      className="bg-white border border-bo rounded-xl p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-bo pb-2.5">
        <div className="flex items-center gap-2">
          <ShieldAlert className={`w-4 h-4 shrink-0 ${criticalCount > 0 ? 'text-red-700' : 'text-amber-700'}`} />
          <h3 className="font-serif font-bold text-sm text-ink">
            Statutory 60 / 20 / 20 &amp; 5% Reserve Compliance Alerts · {scopeLabel}
          </h3>
        </div>
        <span className="text-[11px] font-mono text-mu tabular-nums">
          {criticalCount} critical · {warningCount} warning · {alerts.length} total
        </span>
      </div>

      <div className="divide-y divide-bo border border-bo rounded-lg">
        {alerts.map((alert) => {
          const icon =
            alert.severity === 'critical' ? (
              <ShieldAlert className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            ) : alert.severity === 'warning' ? (
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
            );

          return (
            <div
              key={alert.id}
              className="px-3.5 py-2.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {icon}
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <strong className="text-ink">{alert.headline}</strong>
                    <span className="text-[11px] font-mono text-mu">· {alert.pillar}</span>
                  </div>
                  <p className="text-[11px] text-mu leading-relaxed">{alert.detail}</p>
                </div>
              </div>

              {onDrilldown && (
                <button
                  type="button"
                  onClick={() => onDrilldown(alert.targetView)}
                  className="px-2.5 py-1.5 rounded-lg border border-bo bg-slate-50 hover:bg-slate-100 text-ink font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  <span>Inspect</span>
                  <ArrowRight className="w-3 h-3 shrink-0" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
