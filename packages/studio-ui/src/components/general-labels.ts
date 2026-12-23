export interface GeneralUiLabels {
  languageRegion: string;
  footerBar: string;
  marketPulse: string;
  backup: string;
  languageDesc: string;
  translateHostDesc: string;
  currencyDesc: string;
  cacheDesc: string;
  exportDesc: string;
  compactDesc: string;
  marketDesc: string;
  marketFooterDesc: string;
  backupDesc: string;
}

const EN: GeneralUiLabels = {
  languageRegion: 'Language & Region',
  footerBar: 'Composer Footer',
  marketPulse: 'Market Pulse',
  backup: 'Settings Backup',
  languageDesc: 'Display language for Oasis panels and controls.',
  translateHostDesc: 'Localize Antigravity sidebar and menu labels.',
  currencyDesc: 'Display currency for estimated API reference costs.',
  cacheDesc: 'Show live prompt cache hit ratio in the composer footer.',
  exportDesc: 'Add a quick Markdown export action in the composer footer.',
  compactDesc: 'Show a /compact shortcut when context usage runs high.',
  marketDesc: 'Stream live watchlist quotes in Overview and composer footer.',
  marketFooterDesc: 'Pin your primary market symbol in the composer footer bar.',
  backupDesc: 'Export or restore Oasis preferences and scene presets as JSON.',
};

const BY_LOCALE: Record<string, GeneralUiLabels> = {
  en: EN,
  'zh-CN': {
    languageRegion: '语言与地区',
    footerBar: '输入框底部栏',
    marketPulse: '实时行情',
    backup: '配置备份',
    languageDesc: 'Oasis 面板与控件的界面显示语言。',
    translateHostDesc: '汉化 Antigravity 宿主侧栏与菜单标签。',
    currencyDesc: '估算 API 参考费用时使用的货币单位。',
    cacheDesc: '在输入框底部实时显示提示词缓存命中率。',
    exportDesc: '在输入框底部提供一键导出 Markdown 快捷按钮。',
    compactDesc: '当上下文占用偏高时在底部显示 /compact 快捷入口。',
    marketDesc: '在概览页与输入框底部实时刷新自选行情数据。',
    marketFooterDesc: '将主盯盘标的固定显示在输入框底部栏中。',
    backupDesc: '以 JSON 格式导出或恢复 Oasis 偏好设置与场景预设。',
  },
  'zh-TW': {
    languageRegion: '語言與地區',
    footerBar: '輸入框底部列',
    marketPulse: '即時行情',
    backup: '設定備份',
    languageDesc: 'Oasis 面板與控制項的介面顯示語言。',
    translateHostDesc: '在地化 Antigravity 宿主側欄與選單標籤。',
    currencyDesc: '估算 API 參考費用時使用的貨幣單位。',
    cacheDesc: '在輸入框底部即時顯示提示詞快取命中率。',
    exportDesc: '在輸入框底部提供一鍵匯出 Markdown 快捷按鈕。',
    compactDesc: '當上下文佔用偏高時在底部顯示 /compact 快捷入口。',
    marketDesc: '在概覽頁與輸入框底部即時更新自選行情數據。',
    marketFooterDesc: '將主要關注標的固定顯示於輸入框底部列。',
    backupDesc: '以 JSON 格式匯出或還原 Oasis 偏好設定與場景預設。',
  },
  ja: {
    languageRegion: '言語と地域', footerBar: '入力フッターバー', marketPulse: 'マーケットパルス', backup: '設定バックアップ',
    languageDesc: 'Oasis パネルとコントロールの表示言語。',
    translateHostDesc: 'Antigravity のサイドバーとメニューを翻訳します。',
    currencyDesc: 'API 参考コストの表示通貨。',
    cacheDesc: '入力フッターにキャッシュヒット率を表示します。',
    exportDesc: '入力フッターに Markdown エクスポートボタンを追加します。',
    compactDesc: 'コンテキスト使用率が高い時に /compact ボタンを表示します。',
    marketDesc: '概要と入力フッターにリアルタイム相場を表示します。',
    marketFooterDesc: '先頭のウォッチ銘柄を入力フッターに固定します。',
    backupDesc: 'Oasis の設定とプリセットを JSON で入出力します。',
  },
  ko: {
    languageRegion: '언어 및 지역', footerBar: '입력 하단 바', marketPulse: '실시간 시세', backup: '설정 백업',
    languageDesc: 'Oasis 패널과 컨트롤의 표시 언어입니다.',
    translateHostDesc: 'Antigravity 사이드바와 메뉴 라벨을 번역합니다.',
    currencyDesc: '예상 API 참고 비용의 표시 통화입니다.',
    cacheDesc: '입력 하단에 실시간 캐시 적중률을 표시합니다.',
    exportDesc: '입력 하단에 Markdown 내보내기 버튼을 추가합니다.',
    compactDesc: '컨텍스트 사용량이 높을 때 /compact 단축 버튼을 표시합니다.',
    marketDesc: '개요와 입력 하단에 실시간 관심 시세를 표시합니다.',
    marketFooterDesc: '대표 관심 종목을 입력 하단 바에 고정합니다.',
    backupDesc: 'Oasis 환경설정과 프리셋을 JSON으로 내보내거나 복원합니다.',
  },
  de: {
    languageRegion: 'Sprache & Region', footerBar: 'Eingabeleiste', marketPulse: 'Markt-Ticker', backup: 'Einstellungs-Backup',
    languageDesc: 'Anzeigesprache für Oasis-Panels und Steuerelemente.',
    translateHostDesc: 'Übersetzt Seitenleiste und Menüs von Antigravity.',
    currencyDesc: 'Anzeigewährung für geschätzte API-Referenzkosten.',
    cacheDesc: 'Zeigt die Prompt-Cache-Trefferquote in der Eingabeleiste.',
    exportDesc: 'Fügt eine Markdown-Export-Schaltfläche hinzu.',
    compactDesc: 'Zeigt /compact bei hoher Kontextauslastung.',
    marketDesc: 'Lädt Live-Kurse für Übersicht und Eingabeleiste.',
    marketFooterDesc: 'Heftet das erste Marktsymbol an die Eingabeleiste.',
    backupDesc: 'Exportiert oder importiert Oasis-Einstellungen als JSON.',
  },
  fr: {
    languageRegion: 'Langue et région', footerBar: 'Barre de saisie', marketPulse: 'Marchés en direct', backup: 'Sauvegarde',
    languageDesc: 'Langue d’affichage des panneaux et contrôles Oasis.',
    translateHostDesc: 'Localise la barre latérale et les menus d’Antigravity.',
    currencyDesc: 'Devise utilisée pour les coûts API estimés.',
    cacheDesc: 'Affiche le taux de cache de prompt dans la barre.',
    exportDesc: 'Ajoute un bouton d’export Markdown rapide.',
    compactDesc: 'Affiche le raccourci /compact lorsque le contexte est élevé.',
    marketDesc: 'Affiche les cours en direct dans Vue d’ensemble et la barre.',
    marketFooterDesc: 'Épingle le symbole principal dans la barre de saisie.',
    backupDesc: 'Exporte ou restaure les réglages Oasis au format JSON.',
  },
  es: {
    languageRegion: 'Idioma y región', footerBar: 'Barra inferior', marketPulse: 'Cotizaciones', backup: 'Copia de ajustes',
    languageDesc: 'Idioma de interfaz para los paneles de Oasis.',
    translateHostDesc: 'Traduce la barra lateral y los menús de Antigravity.',
    currencyDesc: 'Moneda mostrada para los costos estimados de API.',
    cacheDesc: 'Muestra la tasa de acierto de caché en la barra inferior.',
    exportDesc: 'Agrega un botón rápido para exportar a Markdown.',
    compactDesc: 'Muestra /compact cuando el uso de contexto es alto.',
    marketDesc: 'Transmite cotizaciones en vivo en Resumen y la barra.',
    marketFooterDesc: 'Fija el símbolo principal en la barra inferior.',
    backupDesc: 'Exporta o restaura los ajustes de Oasis en JSON.',
  },
  'pt-BR': {
    languageRegion: 'Idioma e região', footerBar: 'Barra inferior', marketPulse: 'Cotações ao vivo', backup: 'Backup de ajustes',
    languageDesc: 'Idioma exibido nos painéis e controles do Oasis.',
    translateHostDesc: 'Traduz a barra lateral e os menus do Antigravity.',
    currencyDesc: 'Moeda usada para custos estimados de API.',
    cacheDesc: 'Mostra a taxa de cache de prompt na barra inferior.',
    exportDesc: 'Adiciona exportação rápida em Markdown na barra.',
    compactDesc: 'Mostra /compact quando o uso de contexto está alto.',
    marketDesc: 'Exibe cotações ao vivo em Visão geral e na barra.',
    marketFooterDesc: 'Fixa o símbolo principal na barra inferior.',
    backupDesc: 'Exporta ou restaura preferências do Oasis em JSON.',
  },
  ru: {
    languageRegion: 'Язык и регион', footerBar: 'Нижняя панель', marketPulse: 'Котировки', backup: 'Резервная копия',
    languageDesc: 'Язык интерфейса панелей и элементов Oasis.',
    translateHostDesc: 'Локализует боковую панель и меню Antigravity.',
    currencyDesc: 'Валюта отображения оценочных затрат API.',
    cacheDesc: 'Показывает процент попаданий кэша в нижней панели.',
    exportDesc: 'Добавляет кнопку быстрого экспорта Markdown.',
    compactDesc: 'Показывает кнопку /compact при высоком контексте.',
    marketDesc: 'Обновляет котировки в Обзоре и нижней панели.',
    marketFooterDesc: 'Закрепляет основной тикер в нижней панели ввода.',
    backupDesc: 'Экспорт и восстановление настроек Oasis в формате JSON.',
  },
  vi: {
    languageRegion: 'Ngôn ngữ & Khu vực', footerBar: 'Thanh chân trang', marketPulse: 'Thị trường trực tiếp', backup: 'Sao lưu cài đặt',
    languageDesc: 'Ngôn ngữ hiển thị cho bảng điều khiển Oasis.',
    translateHostDesc: 'Việt hóa thanh bên và menu của Antigravity.',
    currencyDesc: 'Đơn vị tiền tệ cho chi phí API ước tính.',
    cacheDesc: 'Hiển thị tỷ lệ dùng lại bộ nhớ đệm ở thanh nhập.',
    exportDesc: 'Thêm nút xuất Markdown nhanh ở thanh nhập.',
    compactDesc: 'Hiển thị nút /compact khi ngữ cảnh gần đầy.',
    marketDesc: 'Cập nhật giá thị trường ở Tổng quan và thanh nhập.',
    marketFooterDesc: 'Ghim mã theo dõi chính trên thanh chân trang.',
    backupDesc: 'Xuất hoặc khôi phục cấu hình Oasis dưới dạng JSON.',
  },
  th: {
    languageRegion: 'ภาษาและภูมิภาค', footerBar: 'แถบด้านล่างช่องพิมพ์', marketPulse: 'ราคาตลาดสด', backup: 'สำรองการตั้งค่า',
    languageDesc: 'ภาษาที่แสดงบนแผงควบคุมและปุ่มของ Oasis',
    translateHostDesc: 'แปลแถบด้านข้างและเมนูของ Antigravity',
    currencyDesc: 'สกุลเงินสำหรับค่าประมาณการใช้งาน API',
    cacheDesc: 'แสดงอัตราแคชพรอมต์แบบสดในแถบด้านล่าง',
    exportDesc: 'เพิ่มปุ่มส่งออก Markdown ด่วนในแถบด้านล่าง',
    compactDesc: 'แสดงปุ่ม /compact เมื่อบริบทใกล้เต็ม',
    marketDesc: 'แสดงราคาตลาดสดในภาพรวมและแถบด้านล่าง',
    marketFooterDesc: 'ปักหมุดสัญลักษณ์หลักไว้ในแถบด้านล่าง',
    backupDesc: 'ส่งออกหรือกู้คืนการตั้งค่า Oasis เป็นไฟล์ JSON',
  },
  tr: {
    languageRegion: 'Dil ve Bölge', footerBar: 'Alt Giriş Çubuğu', marketPulse: 'Canlı Piyasa', backup: 'Ayar Yedeği',
    languageDesc: 'Oasis panelleri ve denetimleri için arayüz dili.',
    translateHostDesc: 'Antigravity kenar çubuğu ve menülerini yerelleştirir.',
    currencyDesc: 'Tahmini API referans maliyetlerinin para birimi.',
    cacheDesc: 'Giriş çubuğunda canlı önbellek isabet oranını gösterir.',
    exportDesc: 'Alt çubuğa hızlı Markdown dışa aktarma düğmesi ekler.',
    compactDesc: 'Bağlam kullanımı yükseldiğinde /compact kısayolu gösterir.',
    marketDesc: 'Genel Bakış ve alt çubukta canlı fiyatları akıtır.',
    marketFooterDesc: 'İlk piyasa sembolünü alt giriş çubuğuna sabitler.',
    backupDesc: 'Oasis tercihlerini ve ön ayarları JSON olarak yedekler.',
  },
};

export function getGeneralUiLabels(locale: string): GeneralUiLabels {
  return BY_LOCALE[locale] ?? BY_LOCALE[locale.split('-')[0] ?? 'en'] ?? EN;
}
