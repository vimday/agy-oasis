import type { LocaleId } from '../types.js';

/** v2.27.0 Flagships (Flexoki, Kanagawa, Rams) & Surface/Material/Craft Workshop labels across 13 locales. */
export const EN_THEMES_V27 = {
  'oasis.theme.flexoki': 'Flexoki',
  'oasis.theme.kanagawa': 'Kanagawa',
  'oasis.theme.rams': 'Rams',
  'oasis.theme.velvet': 'Velvet',
  'oasis.theme.prism': 'Oasis Prism',
  'oasis.theme.celadon': 'Celadon',
  'oasis.theme.aperture': 'Aperture',
  'oasis.theme.surfaceStyle': 'Surface',
  'oasis.theme.surfaceLayered': 'Layered',
  'oasis.theme.surfaceHairline': 'Hairline',
  'oasis.theme.surfaceFramed': 'Framed',
  'oasis.theme.surfaceFlat': 'Flat',
  'oasis.theme.glassMaterial': 'Overlay Glass',
  'oasis.theme.glassOpaque': 'Opaque',
  'oasis.theme.glassSubtle': 'Subtle',
  'oasis.theme.glassLiquid': 'Liquid',
  'oasis.theme.ambientWash': 'Ambient Wash',
  'oasis.theme.washOff': 'Off',
  'oasis.theme.washSubtle': 'Subtle',
  'oasis.theme.washLuminous': 'Luminous',
  'oasis.theme.syntaxStyle': 'Syntax Style',
  'oasis.theme.syntaxPreset': 'Preset',
  'oasis.theme.syntaxCalm': 'Calm',
  'oasis.theme.syntaxMono': 'Mono',
  'oasis.theme.polarity': 'Polarity',
  'oasis.theme.craftDrawer': 'Craft & Atmosphere',
  'oasis.theme.surfaceChroma': 'Surface Tint',
  'oasis.theme.radiusScale': 'Corner Radius',
  'oasis.theme.userBubbleTint': 'Tint User Bubble',
  'oasis.theme.searchPresets': 'Search themes…',
  'oasis.theme.shareCode': 'Copy Code',
  'oasis.theme.importCode': 'Import',
  'oasis.theme.copiedCode': 'Theme code copied',
  'oasis.theme.importedCode': 'Theme code applied',
  'oasis.theme.invalidCode': 'Invalid theme code',
  'oasis.theme.composerFocus': 'Composer Focus',
  'oasis.theme.focusAuto': 'Auto',
  'oasis.theme.focusRing': 'Prism Ring',
  'oasis.theme.focusLine': 'Bottom Bar',
  'oasis.theme.focusNone': 'None',
  'oasis.theme.proseAccent': 'Prose Optics',
  'oasis.theme.proseMinimal': 'Minimal',
  'oasis.theme.proseBalanced': 'Balanced',
  'oasis.theme.proseEditorial': 'Editorial',
  'oasis.theme.surfaceGrain': 'Matte Grain',
} as const;

type ThemeV27Record = Readonly<Record<keyof typeof EN_THEMES_V27, string>>;

const mk = (v: readonly string[]): ThemeV27Record => {
  const keys = Object.keys(EN_THEMES_V27) as (keyof typeof EN_THEMES_V27)[];
  const out = {} as Record<keyof typeof EN_THEMES_V27, string>;
  keys.forEach((k, i) => { out[k] = v[i]!; });
  return Object.freeze(out);
};

export const THEMES_V27_BY_LOCALE: Readonly<Record<Exclude<LocaleId, 'en' | 'zh-TW'>, ThemeV27Record>> = Object.freeze({
  'zh-CN': mk([
    '墨纸柔光', '浮世浪墨', '博朗极境', '丝绒暮金', '绿洲棱镜', '天青汝窑', '徕卡光圈', '界面材质', '层次', '发丝线', '精框', '扁平',
    '浮层玻璃', '实色', '微透', '液态', '顶部微光', '关闭', '柔和', '明晰',
    '语法克制度', '预设', '静谧', '极简', '明暗极性', '材质与氛围精调', '底色微染', '圆角比例',
    '用户气泡微染', '搜索主题…', '复制主题码', '导入', '已复制主题码', '已导入主题码', '无效的主题码',
    '输入框焦点', '自动', '炫彩外框', '底横杠', '极简无', '正文微彩', '素雅', '均衡', '杂志', '哑光颗粒',
  ]),
  ja: mk([
    'フレキソキ', '神奈川浪墨', 'ラムズ工業', 'ベルベット暮金', 'オアシスプリズム', '天青汝窯', 'ライカ光圏', 'サーフェス', 'レイヤー', 'ヘアライン', 'フレーム', 'フラット',
    'ガラス質感', '不透明', '控えめ', 'リキッド', '上部環境光', 'オフ', '控えめ', '鮮明',
    '構文の抑揚', 'プリセット', '静謐', 'モノ', '明暗モード', '質感と雰囲気の微調整', '下地の彩度', '角丸スケール',
    'ユーザー吹き出し色調', 'テーマを検索…', 'コードをコピー', 'インポート', 'テーマコードをコピーしました', 'テーマコードを適用しました', '無効なテーマコード',
    '入力欄フォーカス', '自動', 'プリズム枠', '下線バー', 'なし', '本文アクセント', 'ミニマル', 'バランス', '雑誌調', 'マット粒子',
  ]),
  ko: mk([
    '플렉소키', '카나가와', '람스', '벨벳 모금', '오아시스 프리즘', '청자 비색', '라이카 조리개', '표면 스타일', '레이어', '헤어라인', '프레임', '플랫',
    '오버레이 글래스', '불투명', '은은함', '리퀴드', '상단 앰비언트', '끔', '은은함', '선명함',
    '구문 강조', '프리셋', '차분함', '모노', '명암 모드', '재질 및 분위기 세부 조정', '표면 채도', '모서리 반경',
    '사용자 말풍선 색조', '테마 검색…', '코드 복사', '가져오기', '테마 코드가 복사되었습니다', '테마 코드가 적용되었습니다', '잘못된 테마 코드',
    '입력창 포커스', '자동', '프리즘 링', '하단 바', '없음', '본문 색조', '미니멀', '균형', '매거진', '매트 입자',
  ]),
  fr: mk([
    'Flexoki', 'Kanagawa', 'Rams', 'Velours', 'Oasis Prism', 'Céladon', 'Aperture', 'Surface', 'Superposé', 'Fin filet', 'Encadré', 'Plat',
    'Verre flottant', 'Opaque', 'Subtil', 'Liquide', 'Halo supérieur', 'Désactivé', 'Subtil', 'Lumineux',
    'Style syntaxique', 'Préréglé', 'Calme', 'Mono', 'Polarité', 'Matière & atmosphère', 'Teinte de fond', 'Rayon des coins',
    'Teinter la bulle', 'Rechercher un thème…', 'Copier le code', 'Importer', 'Code copié', 'Thème importé', 'Code invalide',
    'Focus saisie', 'Auto', 'Anneau', 'Barre bas', 'Aucun', 'Teinte texte', 'Minimal', 'Équilibré', 'Éditorial', 'Grain mat',
  ]),
  de: mk([
    'Flexoki', 'Kanagawa', 'Rams', 'Samt', 'Oasis Prism', 'Seladon', 'Aperture', 'Oberfläche', 'Ebenen', 'Haarlinie', 'Gerahmt', 'Flach',
    'Overlay-Glas', 'Deckend', 'Dezent', 'Flüssig', 'Kopflicht', 'Aus', 'Dezent', 'Leuchtend',
    'Syntax-Stil', 'Standard', 'Ruhig', 'Mono', 'Polarität', 'Material & Atmosphäre', 'Flächentönung', 'Eckenradius',
    'Nutzerblase tönen', 'Themen suchen…', 'Code kopieren', 'Importieren', 'Code kopiert', 'Thema importiert', 'Ungültiger Code',
    'Eingabefokus', 'Auto', 'Prismaring', 'Unterlinie', 'Keine', 'Textakzent', 'Minimal', 'Ausgewogen', 'Editorial', 'Mattkorn',
  ]),
  es: mk([
    'Flexoki', 'Kanagawa', 'Rams', 'Terciopelo', 'Oasis Prism', 'Celadón', 'Aperture', 'Superficie', 'Capas', 'Línea fina', 'Enmarcado', 'Plano',
    'Vidrio flotante', 'Opaco', 'Sutil', 'Líquido', 'Luz superior', 'Apagado', 'Sutil', 'Luminoso',
    'Estilo sintáctico', 'Predefinido', 'Calma', 'Mono', 'Polaridad', 'Material y atmósfera', 'Tinte base', 'Radio de borde',
    'Teñir burbuja', 'Buscar temas…', 'Copiar código', 'Importar', 'Código copiado', 'Tema importado', 'Código inválido',
    'Foco de entrada', 'Auto', 'Anillo', 'Línea', 'Ninguno', 'Matiz texto', 'Mínimo', 'Equilibrado', 'Editorial', 'Grano mate',
  ]),
  'pt-BR': mk([
    'Flexoki', 'Kanagawa', 'Rams', 'Veludo', 'Oasis Prism', 'Celadon', 'Aperture', 'Superfície', 'Camadas', 'Fio fino', 'Moldura', 'Plano',
    'Vidro flutuante', 'Opaco', 'Sutil', 'Líquido', 'Brilho superior', 'Desligado', 'Sutil', 'Luminoso',
    'Estilo de sintaxe', 'Padrão', 'Calmo', 'Mono', 'Polaridade', 'Material e atmosfera', 'Matiz da base', 'Raio dos cantos',
    'Tingir bolha', 'Buscar temas…', 'Copiar código', 'Importar', 'Código copiado', 'Tema aplicado', 'Código inválido',
    'Foco da entrada', 'Auto', 'Anel', 'Linha', 'Nenhum', 'Matiz texto', 'Mínimo', 'Equilibrado', 'Editorial', 'Grão fosco',
  ]),
  ru: mk([
    'Flexoki', 'Канагава', 'Рамс', 'Бархат', 'Oasis Prism', 'Селадон', 'Апертура', 'Поверхность', 'Слои', 'Тонкая линия', 'Рамка', 'Плоский',
    'Стекло слоёв', 'Матовый', 'Мягкий', 'Жидкий', 'Верхний свет', 'Выкл', 'Мягкий', 'Яркий',
    'Синтаксис', 'Пресет', 'Спокойный', 'Моно', 'Полярность', 'Материал и атмосфера', 'Оттенок фона', 'Скругление',
    'Оттенок реплики', 'Поиск тем…', 'Копировать код', 'Импорт', 'Код скопирован', 'Тема применена', 'Неверный код',
    'Фокус ввода', 'Авто', 'Кольцо', 'Линия', 'Нет', 'Акцент текста', 'Минимум', 'Баланс', 'Журнал', 'Мат. зерно',
  ]),
  tr: mk([
    'Flexoki', 'Kanagawa', 'Rams', 'Kadife', 'Oasis Prism', 'Seladon', 'Aperture', 'Yüzey', 'Katmanlı', 'İnce Çizgi', 'Çerçeveli', 'Düz',
    'Cam Yüzey', 'Opak', 'Hafif', 'Sıvı', 'Üst Işık', 'Kapalı', 'Hafif', 'Parlak',
    'Sözdizimi Stili', 'Varsayılan', 'Sakin', 'Mono', 'Kutupluluk', 'Doku ve Atmosfer', 'Zemin Tonu', 'Köşe Yarıçapı',
    'Balon Tonu', 'Tema ara…', 'Kodu Kopyala', 'İçe Aktar', 'Tema kodu kopyalandı', 'Tema uygulandı', 'Geçersiz tema kodu',
    'Giriş Odağı', 'Oto', 'Prizma', 'Alt Çizgi', 'Yok', 'Metin Tonu', 'Minimal', 'Dengeli', 'Editoryal', 'Mat Doku',
  ]),
  vi: mk([
    'Flexoki', 'Kanagawa', 'Rams', 'Nhung Kim', 'Oasis Prism', 'Thanh Ngọc', 'Aperture', 'Bề mặt', 'Nhiều lớp', 'Nét mảnh', 'Có khung', 'Phẳng',
    'Kính nổi', 'Đục', 'Nhẹ', 'Lỏng', 'Ánh sáng đỉnh', 'Tắt', 'Nhẹ', 'Rõ nét',
    'Kiểu cú pháp', 'Mặc định', 'Dịu mắt', 'Đơn sắc', 'Sáng / Tối', 'Chất liệu & không gian', 'Sắc độ nền', 'Bo góc',
    'Nhuộm bóng thoại', 'Tìm chủ đề…', 'Chép mã', 'Nhập', 'Đã sao chép mã chủ đề', 'Đã áp dụng mã chủ đề', 'Mã chủ đề không hợp lệ',
    'Tiêu điểm nhập', 'Tự động', 'Viền sáng', 'Gạch đáy', 'Ẩn', 'Sắc văn bản', 'Tối giản', 'Cân bằng', 'Tạp chí', 'Hạt mịn',
  ]),
  th: mk([
    'เฟลกโซกิ', 'คานางาวะ', 'รามส์', 'กำมะหยี่ทอง', 'โอเอซิสปริซึม', 'ศิลาดล', 'อะเพอร์เจอร์', 'พื้นผิว', 'มีมิติ', 'เส้นบาง', 'มีกรอบ', 'แฟลต',
    'กระจกซ้อนทับ', 'ทึบแสง', 'นุ่มนวล', 'ลิควิด', 'แสงบรรยากาศบน', 'ปิด', 'นุ่มนวล', 'สว่างชัด',
    'สไตล์ซินแทกซ์', 'ค่าเริ่มต้น', 'สงบ', 'โมโน', 'โหมดสี', 'ปรับวัสดุและบรรยากาศ', 'โทนสีพื้นหลัง', 'ความโค้งมุม',
    'ย้อมสีกรอบข้อความ', 'ค้นหาธีม…', 'คัดลอกโค้ด', 'นำเข้า', 'คัดลอกโค้ดธีมแล้ว', 'ใช้โค้ดธีมแล้ว', 'โค้ดธีมไม่ถูกต้อง',
    'โฟกัสช่องข้อความ', 'อัตโนมัติ', 'วงแหวน', 'เส้นล่าง', 'ปิด', 'สีข้อความ', 'มินิมอล', 'สมดุล', 'นิตยสาร', 'เกรนด้าน',
  ]),
});
