import type { LocaleId } from '../types.js';

/** v2.30.0 Wave 2 localized UI strings across all 13 locales (zh-TW auto-derived from zh-CN). */
export const EN_V230_I18N = {
  'oasis.ambient.label': 'Focus Soundscape',
  'oasis.ambient.off': 'Off',
  'oasis.ambient.brownNoise': 'Brown Noise',
  'oasis.ambient.rainWindow': 'Window Rain',
  'oasis.ambient.lofiWarmth': 'Lo-Fi Warmth',
  'oasis.ambient.volume': 'Ambient Level',
  'oasis.typo.presetNative': 'Host Native',
  'oasis.theme.exportTitle': 'Export Theme Config',
  'oasis.theme.exportCopied': 'Copied {format} theme',
  'oasis.rules.recipes': 'Quick Recipes',
  'oasis.rules.webhook': 'HTTPS Webhook',
  'oasis.rules.recipeLongTask': 'Long task (> 2m) → Notify',
  'oasis.rules.recipeHighCtx': 'High context (≥ 85%) → Notify',
  'oasis.rules.recipeError': 'Error → Chime & Notify',
  'oasis.usage.today': 'Today',
  'oasis.usage.last7d': '7 Days',
  'oasis.usage.last30d': '30 Days',
  'oasis.accounts.deferredBanner': 'Account switch queued ({label}) — relaunch Antigravity to activate.',
  'oasis.accounts.relaunchNow': 'Relaunch Now',
  'oasis.pet.physics': 'Physics',
  'oasis.pet.blend': 'Frame Blend',
  'oasis.pet.fps': 'FPS',
  'oasis.composer.autoAllowGuard': 'Auto-Allow Approval Guard',
} as const;

type V230Record = Readonly<Record<keyof typeof EN_V230_I18N, string>>;

const mk = (v: readonly string[]): V230Record => {
  const keys = Object.keys(EN_V230_I18N) as (keyof typeof EN_V230_I18N)[];
  const out = {} as Record<keyof typeof EN_V230_I18N, string>;
  keys.forEach((k, i) => { out[k] = v[i]!; });
  return Object.freeze(out);
};

export const V230_I18N_BY_LOCALE: Readonly<Record<Exclude<LocaleId, 'en' | 'zh-TW'>, V230Record>> = Object.freeze({
  'zh-CN': mk([
    '专注氛围音景', '关闭', '柔和布朗噪音', '窗边微雨', '黑胶暖底噪', '氛围音量',
    '宿主原生', '导出主题配置', '已复制 {format} 主题',
    '一键场景模板', 'HTTPS Webhook', '长任务 (>2分) → 系统通知', '上下文 ≥85% → 系统通知', '出错 → 提示音与通知',
    '今日', '近 7 天', '近 30 天',
    '账号切换已排队（{label}）— 重启 Antigravity 后生效。', '立即重启',
    '物理弹性', '帧混合', '帧率', '自动放行安全审批',
  ]),
  ja: mk([
    '集中アンビエント音', 'オフ', 'ブラウンノイズ', '窓辺の雨音', 'Lo-Fi 温もり', 'アンビエント音量',
    'ホスト標準', 'テーマ設定を書き出す', '{format} テーマをコピーしました',
    'クイックレシピ', 'HTTPS Webhook', '長時間タスク (>2分) → 通知', 'コンテキスト ≥85% → 通知', 'エラー → チャイム＆通知',
    '今日', '7日間', '30日間',
    'アカウント切替を予約中（{label}）— Antigravity 再起動で有効化。', '今すぐ再起動',
    '物理プリセット', 'フレーム補間', 'FPS', '自動承認ガード',
  ]),
  ko: mk([
    '집중 사운드스케이프', '끄기', '브라운 노이즈', '창가 빗소리', '로파이 온기', '앰비언트 볼륨',
    '호스트 기본', '테마 설정 내보내기', '{format} 테마 복사됨',
    '빠른 레시피', 'HTTPS 웹훅', '장기 작업 (>2분) → 알림', '컨텍스트 ≥85% → 알림', '오류 → 차임 및 알림',
    '오늘', '7일', '30일',
    '계정 전환 대기 중 ({label}) — Antigravity를 재시작하면 적용됩니다.', '지금 재시작',
    '물리 프리셋', '프레임 블렌드', 'FPS', '자동 승인 가드',
  ]),
  fr: mk([
    'Ambiance de focus', 'Désactivé', 'Bruit brun', 'Pluie sur vitre', 'Chaleur Lo-Fi', 'Volume ambiant',
    'Natif hôte', 'Exporter le thème', 'Thème {format} copié',
    'Modèles rapides', 'Webhook HTTPS', 'Tâche longue (>2m) → Notifier', 'Contexte ≥85% → Notifier', 'Erreur → Carillon & Notif',
    'Aujourd’hui', '7 jours', '30 jours',
    'Changement de compte en attente ({label}) — relancez Antigravity.', 'Relancer',
    'Physique', 'Fondu d’images', 'IPS', 'Approbation auto',
  ]),
  de: mk([
    'Fokus-Klanglandschaft', 'Aus', 'Braunes Rauschen', 'Fensterregen', 'Lo-Fi Wärme', 'Ambient-Pegel',
    'Host-Nativ', 'Theme exportieren', '{format}-Theme kopiert',
    'Schnell-Rezepte', 'HTTPS-Webhook', 'Lange Aufgabe (>2m) → Melden', 'Kontext ≥85% → Melden', 'Fehler → Ton & Meldung',
    'Heute', '7 Tage', '30 Tage',
    'Kontowechsel vorgemerkt ({label}) — Antigravity neu starten.', 'Jetzt neu starten',
    'Physik', 'Frame-Blend', 'FPS', 'Auto-Freigabe-Schutz',
  ]),
  es: mk([
    'Ambiente de enfoque', 'Desactivado', 'Ruido marrón', 'Lluvia en ventana', 'Calidez Lo-Fi', 'Volumen ambiental',
    'Nativo del host', 'Exportar tema', 'Tema {format} copiado',
    'Recetas rápidas', 'Webhook HTTPS', 'Tarea larga (>2m) → Notificar', 'Contexto ≥85% → Notificar', 'Error → Tono y aviso',
    'Hoy', '7 días', '30 días',
    'Cambio de cuenta en cola ({label}) — reinicia Antigravity para activar.', 'Reiniciar ahora',
    'Física', 'Mezcla de cuadros', 'FPS', 'Aprobación automática',
  ]),
  'pt-BR': mk([
    'Som ambiente de foco', 'Desligado', 'Ruído marrom', 'Chuva na janela', 'Calor Lo-Fi', 'Volume ambiente',
    'Nativo do host', 'Exportar tema', 'Tema {format} copiado',
    'Receitas rápidas', 'Webhook HTTPS', 'Tarefa longa (>2m) → Notificar', 'Contexto ≥85% → Notificar', 'Erro → Sino e aviso',
    'Hoje', '7 dias', '30 dias',
    'Troca de conta na fila ({label}) — reinicie o Antigravity para ativar.', 'Reiniciar agora',
    'Física', 'Transição', 'FPS', 'Aprovação automática',
  ]),
  ru: mk([
    'Фоновый саундскейп', 'Выкл', 'Коричневый шум', 'Дождь за окном', 'Lo-Fi тепло', 'Громкость фона',
    'Нативный хост', 'Экспорт темы', 'Тема {format} скопирована',
    'Быстрые шаблоны', 'HTTPS Webhook', 'Долгая задача (>2м) → Уведомить', 'Контекст ≥85% → Уведомить', 'Ошибка → Звук и уведомл.',
    'Сегодня', '7 дней', '30 дней',
    'Смена аккаунта в очереди ({label}) — перезапустите Antigravity.', 'Перезапустить',
    'Физика', 'Смешивание', 'FPS', 'Авто-одобрение команд',
  ]),
  tr: mk([
    'Odak Ses Ortamı', 'Kapalı', 'Kahverengi Gürültü', 'Pencere Yağmuru', 'Lo-Fi Sıcaklığı', 'Ortam Sesi',
    'Yerel Ana Sistem', 'Temayı Dışa Aktar', '{format} teması kopyalandı',
    'Hızlı Şablonlar', 'HTTPS Webhook', 'Uzun görev (>2dk) → Bildir', 'Bağlam ≥%85 → Bildir', 'Hata → Zil & Bildirim',
    'Bugün', '7 Gün', '30 Gün',
    'Hesap değişimi sırada ({label}) — etkinleştirmek için Antigravity’yi yeniden başlatın.', 'Şimdi Yeniden Başlat',
    'Fizik', 'Kare Karışımı', 'FPS', 'Otomatik Onay Koruması',
  ]),
  vi: mk([
    'Âm thanh tập trung', 'Tắt', 'Nhiễu nâu êm dịu', 'Mưa bên cửa sổ', 'Ấm áp Lo-Fi', 'Âm lượng nền',
    'Mặc định hệ thống', 'Xuất cấu hình chủ đề', 'Đã sao chép chủ đề {format}',
    'Mẫu quy tắc nhanh', 'HTTPS Webhook', 'Tác vụ dài (>2p) → Thông báo', 'Ngữ cảnh ≥85% → Thông báo', 'Lỗi → Chuông & Thông báo',
    'Hôm nay', '7 ngày', '30 ngày',
    'Chuyển tài khoản đang chờ ({label}) — khởi động lại Antigravity để áp dụng.', 'Khởi động lại',
    'Vật lý', 'Pha trộn khung', 'FPS', 'Tự động duyệt lệnh',
  ]),
  th: mk([
    'เสียงบรรยากาศโฟกัส', 'ปิด', 'เสียงบราวน์นอยส์', 'ฝนริมหน้าต่าง', 'Lo-Fi อบอุ่น', 'ระดับเสียงบรรยากาศ',
    'ค่าเริ่มต้นของโฮสต์', 'ส่งออกการตั้งค่าธีม', 'คัดลอกธีม {format} แล้ว',
    'สูตรลัด', 'HTTPS Webhook', 'งานนาน (>2นาที) → แจ้งเตือน', 'บริบท ≥85% → แจ้งเตือน', 'ข้อผิดพลาด → เสียงและแจ้งเตือน',
    'วันนี้', '7 วัน', '30 วัน',
    'คิวสลับบัญชี ({label}) — รีสตาร์ท Antigravity เพื่อใช้งาน', 'รีสตาร์ทเลย',
    'ฟิสิกส์', 'ผสานเฟรม', 'FPS', 'การ์ดอนุมัติอัตโนมัติ',
  ]),
});
