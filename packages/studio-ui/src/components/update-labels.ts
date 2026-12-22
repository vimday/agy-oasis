export interface UpdateUiLabels {
  versionUpdates: string;
  channel: string;
  stable: string;
  beta: string;
  checking: string;
  upToDate: string;
  updateAvailable: string;
  installNow: string;
  downloading: string;
  verifying: string;
  installing: string;
  restarting: string;
  updated: string;
  releaseNotes: string;
  openRelease: string;
  checkFailed: string;
  installFailed: string;
  manualHint: string;
}

const EN: UpdateUiLabels = {
  versionUpdates: 'Version & Updates',
  channel: 'Channel',
  stable: 'Stable',
  beta: 'Beta',
  checking: 'Checking…',
  upToDate: 'Up to date',
  updateAvailable: 'Update available',
  installNow: 'Update Now',
  downloading: 'Downloading…',
  verifying: 'Verifying SHA-256…',
  installing: 'Installing…',
  restarting: 'Restarting Oasis…',
  updated: 'Updated — reconnecting…',
  releaseNotes: 'Release notes',
  openRelease: 'Release',
  checkFailed: 'Update check failed',
  installFailed: 'Update failed',
  manualHint: 'No auto-update bundle attached to this release — open GitHub Release or run agy-oasis update.',
};

const BY_LOCALE: Record<string, UpdateUiLabels> = {
  en: EN,
  'zh-CN': {
    versionUpdates: '版本与更新',
    channel: '更新通道',
    stable: '稳定版',
    beta: '测试版',
    checking: '正在检查…',
    upToDate: '已是最新版本',
    updateAvailable: '发现新版本',
    installNow: '立即更新',
    downloading: '正在下载更新包…',
    verifying: '正在校验 SHA-256…',
    installing: '正在原子替换安装…',
    restarting: '正在重启 Oasis 伴生服务…',
    updated: '更新完成，正在重新连接…',
    releaseNotes: '查看更新说明',
    openRelease: '发布页',
    checkFailed: '检查更新失败',
    installFailed: '自动更新失败',
    manualHint: '该版本未附带自动更新包，请前往 GitHub 发布页或运行 agy-oasis update。',
  },
  'zh-TW': {
    versionUpdates: '版本與更新',
    channel: '更新通道',
    stable: '穩定版',
    beta: '測試版',
    checking: '正在檢查…',
    upToDate: '已是最新版本',
    updateAvailable: '發現新版本',
    installNow: '立即更新',
    downloading: '正在下載更新包…',
    verifying: '正在驗證 SHA-256…',
    installing: '正在原子替換安裝…',
    restarting: '正在重啟 Oasis 伴生服務…',
    updated: '更新完成，正在重新連線…',
    releaseNotes: '檢視更新說明',
    openRelease: '發佈頁',
    checkFailed: '檢查更新失敗',
    installFailed: '自動更新失敗',
    manualHint: '此版本未附帶自動更新包，請前往 GitHub 發佈頁或執行 agy-oasis update。',
  },
  ja: {
    versionUpdates: 'バージョンと更新', channel: 'チャンネル', stable: '安定版', beta: 'ベータ',
    checking: '確認中…', upToDate: '最新です', updateAvailable: '更新あり', installNow: '今すぐ更新',
    downloading: 'ダウンロード中…', verifying: 'SHA-256 検証中…', installing: 'インストール中…',
    restarting: 'Oasis を再起動中…', updated: '更新完了 — 再接続中…', releaseNotes: 'リリースノート',
    openRelease: 'リリース', checkFailed: '更新の確認に失敗しました', installFailed: '更新に失敗しました',
    manualHint: '自動更新バンドルがありません。GitHub リリースまたは agy-oasis update をご利用ください。',
  },
  ko: {
    versionUpdates: '버전 및 업데이트', channel: '채널', stable: '안정', beta: '베타',
    checking: '확인 중…', upToDate: '최신 버전', updateAvailable: '업데이트 가능', installNow: '지금 업데이트',
    downloading: '다운로드 중…', verifying: 'SHA-256 검증 중…', installing: '설치 중…',
    restarting: 'Oasis 재시작 중…', updated: '업데이트 완료 — 재연결 중…', releaseNotes: '릴리스 노트',
    openRelease: '릴리스', checkFailed: '업데이트 확인 실패', installFailed: '업데이트 실패',
    manualHint: '자동 업데이트 번들이 없습니다. GitHub 릴리스 또는 agy-oasis update를 이용하세요.',
  },
  de: {
    versionUpdates: 'Version & Updates', channel: 'Kanal', stable: 'Stabil', beta: 'Beta',
    checking: 'Prüfe…', upToDate: 'Aktuell', updateAvailable: 'Update verfügbar', installNow: 'Jetzt aktualisieren',
    downloading: 'Lade herunter…', verifying: 'Prüfe SHA-256…', installing: 'Installiere…',
    restarting: 'Oasis wird neu gestartet…', updated: 'Aktualisiert — verbinde neu…', releaseNotes: 'Versionshinweise',
    openRelease: 'Release', checkFailed: 'Update-Prüfung fehlgeschlagen', installFailed: 'Update fehlgeschlagen',
    manualHint: 'Kein automatisches Update-Paket enthalten — öffne GitHub Release oder führe agy-oasis update aus.',
  },
  fr: {
    versionUpdates: 'Version et mises à jour', channel: 'Canal', stable: 'Stable', beta: 'Bêta',
    checking: 'Vérification…', upToDate: 'À jour', updateAvailable: 'Mise à jour disponible', installNow: 'Mettre à jour',
    downloading: 'Téléchargement…', verifying: 'Vérification SHA-256…', installing: 'Installation…',
    restarting: 'Redémarrage d’Oasis…', updated: 'Mis à jour — reconnexion…', releaseNotes: 'Notes de version',
    openRelease: 'Version', checkFailed: 'Échec de la vérification des mises à jour', installFailed: 'Échec de la mise à jour',
    manualHint: 'Aucun paquet de mise à jour auto inclus — ouvrez GitHub Release ou exécutez agy-oasis update.',
  },
  es: {
    versionUpdates: 'Versión y actualizaciones', channel: 'Canal', stable: 'Estable', beta: 'Beta',
    checking: 'Comprobando…', upToDate: 'Actualizado', updateAvailable: 'Actualización disponible', installNow: 'Actualizar ahora',
    downloading: 'Descargando…', verifying: 'Verificando SHA-256…', installing: 'Instalando…',
    restarting: 'Reiniciando Oasis…', updated: 'Actualizado — reconectando…', releaseNotes: 'Notas de versión',
    openRelease: 'Versión', checkFailed: 'Error al comprobar actualizaciones', installFailed: 'Error al actualizar',
    manualHint: 'Sin paquete de actualización automática — abre GitHub Release o ejecuta agy-oasis update.',
  },
  'pt-BR': {
    versionUpdates: 'Versão e atualizações', channel: 'Canal', stable: 'Estável', beta: 'Beta',
    checking: 'Verificando…', upToDate: 'Atualizado', updateAvailable: 'Atualização disponível', installNow: 'Atualizar agora',
    downloading: 'Baixando…', verifying: 'Verificando SHA-256…', installing: 'Instalando…',
    restarting: 'Reiniciando Oasis…', updated: 'Atualizado — reconectando…', releaseNotes: 'Notas da versão',
    openRelease: 'Versão', checkFailed: 'Falha ao verificar atualizações', installFailed: 'Falha na atualização',
    manualHint: 'Sem pacote de atualização automática — abra o GitHub Release ou execute agy-oasis update.',
  },
  ru: {
    versionUpdates: 'Версия и обновления', channel: 'Канал', stable: 'Стабильный', beta: 'Бета',
    checking: 'Проверка…', upToDate: 'Актуальная версия', updateAvailable: 'Доступно обновление', installNow: 'Обновить сейчас',
    downloading: 'Загрузка…', verifying: 'Проверка SHA-256…', installing: 'Установка…',
    restarting: 'Перезапуск Oasis…', updated: 'Обновлено — переподключение…', releaseNotes: 'Список изменений',
    openRelease: 'Релиз', checkFailed: 'Не удалось проверить обновления', installFailed: 'Ошибка обновления',
    manualHint: 'Пакет автообновления не приложен — откройте GitHub Release или выполните agy-oasis update.',
  },
  vi: {
    versionUpdates: 'Phiên bản & Cập nhật', channel: 'Kênh', stable: 'Ổn định', beta: 'Beta',
    checking: 'Đang kiểm tra…', upToDate: 'Đã mới nhất', updateAvailable: 'Có bản cập nhật', installNow: 'Cập nhật ngay',
    downloading: 'Đang tải…', verifying: 'Đang kiểm tra SHA-256…', installing: 'Đang cài đặt…',
    restarting: 'Đang khởi động lại Oasis…', updated: 'Đã cập nhật — đang kết nối lại…', releaseNotes: 'Ghi chú phát hành',
    openRelease: 'Bản phát hành', checkFailed: 'Kiểm tra cập nhật thất bại', installFailed: 'Cập nhật thất bại',
    manualHint: 'Bản phát hành không có gói tự động cập nhật — hãy mở GitHub Release hoặc chạy agy-oasis update.',
  },
  th: {
    versionUpdates: 'เวอร์ชันและการอัปเดต', channel: 'ช่องทาง', stable: 'เสถียร', beta: 'เบต้า',
    checking: 'กำลังตรวจสอบ…', upToDate: 'เป็นเวอร์ชันล่าสุดแล้ว', updateAvailable: 'มีอัปเดตใหม่', installNow: 'อัปเดตทันที',
    downloading: 'กำลังดาวน์โหลด…', verifying: 'กำลังตรวจสอบ SHA-256…', installing: 'กำลังติดตั้ง…',
    restarting: 'กำลังรีสตาร์ท Oasis…', updated: 'อัปเดตแล้ว — กำลังเชื่อมต่อใหม่…', releaseNotes: 'บันทึกการเปลี่ยนแปลง',
    openRelease: 'หน้าเผยแพร่', checkFailed: 'ตรวจสอบการอัปเดตไม่สำเร็จ', installFailed: 'อัปเดตไม่สำเร็จ',
    manualHint: 'ไม่มีชุดอัปเดตอัตโนมัติในรุ่นนี้ — เปิด GitHub Release หรือรัน agy-oasis update',
  },
  tr: {
    versionUpdates: 'Sürüm ve Güncellemeler', channel: 'Kanal', stable: 'Kararlı', beta: 'Beta',
    checking: 'Denetleniyor…', upToDate: 'Güncel', updateAvailable: 'Güncelleme mevcut', installNow: 'Şimdi Güncelle',
    downloading: 'İndiriliyor…', verifying: 'SHA-256 doğrulanıyor…', installing: 'Yükleniyor…',
    restarting: 'Oasis yeniden başlatılıyor…', updated: 'Güncellendi — yeniden bağlanılıyor…', releaseNotes: 'Sürüm notları',
    openRelease: 'Sürüm', checkFailed: 'Güncelleme denetimi başarısız', installFailed: 'Güncelleme başarısız',
    manualHint: 'Otomatik güncelleme paketi ekli değil — GitHub Release sayfasını açın veya agy-oasis update çalıştırın.',
  },
};

export function getUpdateUiLabels(locale: string): UpdateUiLabels {
  return BY_LOCALE[locale] ?? BY_LOCALE[locale.split('-')[0] ?? 'en'] ?? EN;
}
