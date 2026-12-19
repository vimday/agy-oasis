export interface PowerDiagLabels {
  daemonPid: string;
  uptime: string;
  cdpHubs: string;
  scopeMode: string;
  nativeHook: string;
  sqliteSpool: string;
  relaunchCdp: string;
  cBinary: string;
  jsFallback: string;
}

const DEFAULT_EN: PowerDiagLabels = {
  daemonPid: 'Daemon PID',
  uptime: 'Uptime',
  cdpHubs: 'CDP Hubs',
  scopeMode: 'Scope Mode',
  nativeHook: 'Native Hook',
  sqliteSpool: 'SQLite / Spool',
  relaunchCdp: 'Relaunch with CDP',
  cBinary: 'C Binary',
  jsFallback: 'JS Fallback',
};

const BY_LOCALE: Record<string, PowerDiagLabels> = {
  en: DEFAULT_EN,
  'zh-CN': {
    daemonPid: '守护进程 PID',
    uptime: '运行时长',
    cdpHubs: 'CDP 窗口数',
    scopeMode: '作用域模式',
    nativeHook: '原生钩子',
    sqliteSpool: 'SQLite / 队列',
    relaunchCdp: '带 CDP 重启宿主',
    cBinary: 'C 原生探针',
    jsFallback: 'JS 备用脚本',
  },
  'zh-TW': {
    daemonPid: '背景服務 PID',
    uptime: '執行時間',
    cdpHubs: 'CDP 視窗數',
    scopeMode: '作用域模式',
    nativeHook: '原生鉤子',
    sqliteSpool: 'SQLite / 佇列',
    relaunchCdp: '以 CDP 重啟宿主',
    cBinary: 'C 原生探針',
    jsFallback: 'JS 備援腳本',
  },
  ja: {
    daemonPid: 'デーモン PID',
    uptime: '稼働時間',
    cdpHubs: 'CDP 接続数',
    scopeMode: 'スコープモード',
    nativeHook: 'ネイティブフック',
    sqliteSpool: 'SQLite / スプール',
    relaunchCdp: 'CDP付きで再起動',
    cBinary: 'C バイナリ',
    jsFallback: 'JS フォールバック',
  },
  ko: {
    daemonPid: '데몬 PID',
    uptime: '가동 시간',
    cdpHubs: 'CDP 허브',
    scopeMode: '스코프 모드',
    nativeHook: '네이티브 훅',
    sqliteSpool: 'SQLite / 스풀',
    relaunchCdp: 'CDP로 재시작',
    cBinary: 'C 바이너리',
    jsFallback: 'JS 폴백',
  },
  de: {
    daemonPid: 'Daemon-PID',
    uptime: 'Laufzeit',
    cdpHubs: 'CDP-Hubs',
    scopeMode: 'Scope-Modus',
    nativeHook: 'Nativer Hook',
    sqliteSpool: 'SQLite / Spool',
    relaunchCdp: 'Mit CDP neu starten',
    cBinary: 'C-Binärdatei',
    jsFallback: 'JS-Fallback',
  },
  fr: {
    daemonPid: 'PID Démon',
    uptime: 'Disponibilité',
    cdpHubs: 'Hubs CDP',
    scopeMode: 'Mode Scope',
    nativeHook: 'Hook Natif',
    sqliteSpool: 'SQLite / File',
    relaunchCdp: 'Relancer avec CDP',
    cBinary: 'Binaire C',
    jsFallback: 'Repli JS',
  },
  es: {
    daemonPid: 'PID del demonio',
    uptime: 'Tiempo activo',
    cdpHubs: 'Hubs CDP',
    scopeMode: 'Modo Scope',
    nativeHook: 'Hook nativo',
    sqliteSpool: 'SQLite / Cola',
    relaunchCdp: 'Reiniciar con CDP',
    cBinary: 'Binario C',
    jsFallback: 'Respaldo JS',
  },
  'pt-BR': {
    daemonPid: 'PID do Daemon',
    uptime: 'Tempo ativo',
    cdpHubs: 'Hubs CDP',
    scopeMode: 'Modo Scope',
    nativeHook: 'Hook Nativo',
    sqliteSpool: 'SQLite / Fila',
    relaunchCdp: 'Reiniciar com CDP',
    cBinary: 'Binário C',
    jsFallback: 'Fallback JS',
  },
  ru: {
    daemonPid: 'PID демона',
    uptime: 'Аптайм',
    cdpHubs: 'CDP окна',
    scopeMode: 'Режим Scope',
    nativeHook: 'Нативный хук',
    sqliteSpool: 'SQLite / Очередь',
    relaunchCdp: 'Перезапустить с CDP',
    cBinary: 'C-бинарник',
    jsFallback: 'JS-резерв',
  },
  vi: {
    daemonPid: 'PID Daemon',
    uptime: 'Thời gian chạy',
    cdpHubs: 'Cửa sổ CDP',
    scopeMode: 'Chế độ Scope',
    nativeHook: 'Hook gốc',
    sqliteSpool: 'SQLite / Hàng đợi',
    relaunchCdp: 'Khởi động lại với CDP',
    cBinary: 'Nhị phân C',
    jsFallback: 'Dự phòng JS',
  },
  id: {
    daemonPid: 'PID Daemon',
    uptime: 'Waktu aktif',
    cdpHubs: 'Hub CDP',
    scopeMode: 'Mode Scope',
    nativeHook: 'Hook Asli',
    sqliteSpool: 'SQLite / Antrean',
    relaunchCdp: 'Mulai ulang dengan CDP',
    cBinary: 'Biner C',
    jsFallback: 'Cadangan JS',
  },
  it: {
    daemonPid: 'PID Demone',
    uptime: 'Attività',
    cdpHubs: 'Hub CDP',
    scopeMode: 'Modalità Scope',
    nativeHook: 'Hook Nativo',
    sqliteSpool: 'SQLite / Coda',
    relaunchCdp: 'Riavvia con CDP',
    cBinary: 'Binario C',
    jsFallback: 'Fallback JS',
  },
};

export function getPowerDiagLabels(locale: string): PowerDiagLabels {
  return BY_LOCALE[locale] ?? BY_LOCALE[locale.split('-')[0] ?? 'en'] ?? DEFAULT_EN;
}
