export type SignalMeta = {
  name: string;
  unit: string;
  min: number | null;
  max: number | null;
  panelId: number;
};

export type MessageMeta = {
  name: string;
  frameId: string;
  signals: SignalMeta[];
};

export type SignalCatalog = {
  dashboardUid: string;
  dashboardTitle: string;
  messages: MessageMeta[];
};

export type SignalStats = { min: number | null; max: number | null; last: number | null };

/** Columnar series: t in ms since epoch, v the mean value per interval. */
export type Series = { t: number[]; v: number[] };

export type RunData = {
  session: string;
  start: number | null;
  end: number | null;
  intervalMs: number;
  catalog: SignalCatalog;
  grafanaUrl: string;
  series: Record<string, Series>;
  stats: Record<string, SignalStats>;
};
