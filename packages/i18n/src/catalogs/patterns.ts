import type { DynamicPattern, LocaleId } from '../types.js';

const p = (items: readonly DynamicPattern[]): readonly DynamicPattern[] => Object.freeze(items);

const ZH_CN_PATTERNS = p([
  ['^Resets in (.+)$', { parts: [{ duration: { group: 1 } }, '后重置'] }, ''],
  ['^(\\d+(?:\\.\\d+)?)%\\s+left$', '剩余 $1%', 'i'],
  ['^(\\d+)\\s+files?\\s+changed$', '$1 个文件已更改', 'i'],
  ['^(\\d+)\\s+of\\s+(\\d+)\\s+tasks\\s+done$', '已完成 $1 / $2 项任务', ''],
  ['^(\\d+)\\s+tasks?\\s+running$', '$1 项任务执行中', ''],
  ['^(\\d+)\\s+pinned\\s+conversations?$', '$1 个置顶会话', ''],
  ['^(\\d+)\\s+projects?$', '$1 个项目', ''],
  ['^Show\\s+(\\d+)\\s+more$', '显示更多 ($1)', 'i'],
  ['^last\\s+seen\\s+(\\d+\\s*[smhd])\\s+ago$', { parts: [{ duration: { group: 1 } }, '前活跃'] }, 'i'],
  ['^Version\\s+(\\d[\\w.-]*)$', '版本 $1', '']
]);

const ZH_TW_PATTERNS = p([
  ['^Resets in (.+)$', { parts: [{ duration: { group: 1 } }, '後重置'] }, ''],
  ['^(\\d+(?:\\.\\d+)?)%\\s+left$', '剩餘 $1%', 'i'],
  ['^(\\d+)\\s+files?\\s+changed$', '$1 個檔案已變更', 'i'],
  ['^(\\d+)\\s+of\\s+(\\d+)\\s+tasks\\s+done$', '已完成 $1 / $2 項任務', ''],
  ['^(\\d+)\\s+tasks?\\s+running$', '$1 項任務執行中', ''],
  ['^(\\d+)\\s+pinned\\s+conversations?$', '$1 個釘選會話', ''],
  ['^(\\d+)\\s+projects?$', '$1 個專案', ''],
  ['^Show\\s+(\\d+)\\s+more$', '顯示更多 ($1)', 'i'],
  ['^last\\s+seen\\s+(\\d+\\s*[smhd])\\s+ago$', { parts: [{ duration: { group: 1 } }, '前活躍'] }, 'i'],
  ['^Version\\s+(\\d[\\w.-]*)$', '版本 $1', '']
]);

export const LOCALE_PATTERNS: Readonly<Record<LocaleId, readonly DynamicPattern[]>> = Object.freeze({
  en: p([]),
  'zh-CN': ZH_CN_PATTERNS,
  'zh-TW': ZH_TW_PATTERNS,
  fr: p([
    ['^Resets in (.+)$', { parts: ['Réinitialisation dans ', { duration: { group: 1 } }] }, ''],
    ['^(\\d+(?:\\.\\d+)?)%\\s+left$', '$1 % restant', 'i'],
    ['^(\\d+)\\s+files?\\s+changed$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'fichier modifié', no: 'fichiers modifiés' }] }, 'i'],
    ['^(\\d+)\\s+of\\s+(\\d+)\\s+tasks\\s+done$', '$1 sur $2 tâches terminées', ''],
    ['^(\\d+)\\s+tasks?\\s+running$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'tâche en cours', no: 'tâches en cours' }] }, ''],
    ['^(\\d+)\\s+pinned\\s+conversations?$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'conversation épinglée', no: 'conversations épinglées' }] }, ''],
    ['^(\\d+)\\s+projects?$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'projet', no: 'projets' }] }, ''],
    ['^Show\\s+(\\d+)\\s+more$', 'Afficher $1 de plus', 'i'],
    ['^last\\s+seen\\s+(\\d+\\s*[smhd])\\s+ago$', { parts: ['vu il y a ', { duration: { group: 1 } }] }, 'i'],
    ['^Version\\s+(\\d[\\w.-]*)$', 'Version $1', '']
  ]),
  ja: p([
    ['^Resets in (.+)$', { parts: [{ duration: { group: 1 } }, '後にリセット'] }, ''],
    ['^(\\d+(?:\\.\\d+)?)%\\s+left$', '残り $1%', 'i'],
    ['^(\\d+)\\s+files?\\s+changed$', '$1 個のファイルを変更', 'i'],
    ['^(\\d+)\\s+of\\s+(\\d+)\\s+tasks\\s+done$', '$1 / $2 件のタスク完了', ''],
    ['^(\\d+)\\s+tasks?\\s+running$', '$1 件のタスクが実行中', ''],
    ['^(\\d+)\\s+pinned\\s+conversations?$', 'ピン留めされた会話 $1 件', ''],
    ['^(\\d+)\\s+projects?$', '$1 件のプロジェクト', ''],
    ['^Show\\s+(\\d+)\\s+more$', 'さらに $1 件表示', 'i'],
    ['^last\\s+seen\\s+(\\d+\\s*[smhd])\\s+ago$', { parts: [{ duration: { group: 1 } }, '前にアクティブ'] }, 'i'],
    ['^Version\\s+(\\d[\\w.-]*)$', 'バージョン $1', '']
  ]),
  ko: p([
    ['^Resets in (.+)$', { parts: [{ duration: { group: 1 } }, ' 후 초기화'] }, ''],
    ['^(\\d+(?:\\.\\d+)?)%\\s+left$', '$1% 남음', 'i'],
    ['^(\\d+)\\s+files?\\s+changed$', '파일 $1개 변경됨', 'i'],
    ['^(\\d+)\\s+of\\s+(\\d+)\\s+tasks\\s+done$', '작업 $1 / $2 완료', ''],
    ['^(\\d+)\\s+tasks?\\s+running$', '작업 $1개 실행 중', ''],
    ['^(\\d+)\\s+pinned\\s+conversations?$', '고정된 대화 $1개', ''],
    ['^(\\d+)\\s+projects?$', '프로젝트 $1개', ''],
    ['^Show\\s+(\\d+)\\s+more$', '$1개 더 보기', 'i'],
    ['^last\\s+seen\\s+(\\d+\\s*[smhd])\\s+ago$', { parts: [{ duration: { group: 1 } }, ' 전 활동'] }, 'i'],
    ['^Version\\s+(\\d[\\w.-]*)$', '버전 $1', '']
  ]),
  de: p([
    ['^Resets in (.+)$', { parts: ['Zurücksetzung in ', { duration: { group: 1 } }] }, ''],
    ['^(\\d+(?:\\.\\d+)?)%\\s+left$', '$1 % übrig', 'i'],
    ['^(\\d+)\\s+files?\\s+changed$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'Datei geändert', no: 'Dateien geändert' }] }, 'i'],
    ['^(\\d+)\\s+of\\s+(\\d+)\\s+tasks\\s+done$', '$1 von $2 Aufgaben erledigt', ''],
    ['^(\\d+)\\s+tasks?\\s+running$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'Aufgabe aktiv', no: 'Aufgaben aktiv' }] }, ''],
    ['^(\\d+)\\s+pinned\\s+conversations?$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'angeheftete Unterhaltung', no: 'angeheftete Unterhaltungen' }] }, ''],
    ['^(\\d+)\\s+projects?$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'Projekt', no: 'Projekte' }] }, ''],
    ['^Show\\s+(\\d+)\\s+more$', '$1 weitere anzeigen', 'i'],
    ['^last\\s+seen\\s+(\\d+\\s*[smhd])\\s+ago$', { parts: ['vor ', { duration: { group: 1 } }, ' gesehen'] }, 'i'],
    ['^Version\\s+(\\d[\\w.-]*)$', 'Version $1', '']
  ]),
  es: p([
    ['^Resets in (.+)$', { parts: ['Se restablece en ', { duration: { group: 1 } }] }, ''],
    ['^(\\d+(?:\\.\\d+)?)%\\s+left$', '$1 % restante', 'i'],
    ['^(\\d+)\\s+files?\\s+changed$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'archivo modificado', no: 'archivos modificados' }] }, 'i'],
    ['^(\\d+)\\s+of\\s+(\\d+)\\s+tasks\\s+done$', '$1 de $2 tareas completadas', ''],
    ['^(\\d+)\\s+tasks?\\s+running$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'tarea en ejecución', no: 'tareas en ejecución' }] }, ''],
    ['^(\\d+)\\s+pinned\\s+conversations?$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'conversación fijada', no: 'conversaciones fijadas' }] }, ''],
    ['^(\\d+)\\s+projects?$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'proyecto', no: 'proyectos' }] }, ''],
    ['^Show\\s+(\\d+)\\s+more$', 'Mostrar $1 más', 'i'],
    ['^last\\s+seen\\s+(\\d+\\s*[smhd])\\s+ago$', { parts: ['visto hace ', { duration: { group: 1 } }] }, 'i'],
    ['^Version\\s+(\\d[\\w.-]*)$', 'Versión $1', '']
  ]),
  ru: p([
    ['^Resets in (.+)$', { parts: ['Сброс через ', { duration: { group: 1 } }] }, ''],
    ['^(\\d+(?:\\.\\d+)?)%\\s+left$', 'Осталось $1%', 'i'],
    ['^(\\d+)\\s+files?\\s+changed$', { parts: [{ group: 1 }, ' ', { plural: { group: 1 }, one: 'файл изменён', few: 'файла изменено', many: 'файлов изменено' }] }, 'i'],
    ['^(\\d+)\\s+of\\s+(\\d+)\\s+tasks\\s+done$', { parts: ['Выполнено ', { group: 1 }, ' из ', { group: 2 }, ' ', { plural: { group: 2 }, one: 'задачи', few: 'задач', many: 'задач' }] }, ''],
    ['^(\\d+)\\s+tasks?\\s+running$', { parts: ['Активно ', { group: 1 }, ' ', { plural: { group: 1 }, one: 'задача', few: 'задачи', many: 'задач' }] }, ''],
    ['^(\\d+)\\s+pinned\\s+conversations?$', { parts: [{ group: 1 }, ' ', { plural: { group: 1 }, one: 'закреплённый диалог', few: 'закреплённых диалога', many: 'закреплённых диалогов' }] }, ''],
    ['^(\\d+)\\s+projects?$', { parts: [{ group: 1 }, ' ', { plural: { group: 1 }, one: 'проект', few: 'проекта', many: 'проектов' }] }, ''],
    ['^Show\\s+(\\d+)\\s+more$', 'Показать ещё $1', 'i'],
    ['^last\\s+seen\\s+(\\d+\\s*[smhd])\\s+ago$', { parts: ['активен ', { duration: { group: 1 } }, ' назад'] }, 'i'],
    ['^Version\\s+(\\d[\\w.-]*)$', 'Версия $1', '']
  ]),
  vi: p([
    ['^Resets in (.+)$', { parts: ['Đặt lại sau ', { duration: { group: 1 } }] }, ''],
    ['^(\\d+(?:\\.\\d+)?)%\\s+left$', 'Còn $1%', 'i'],
    ['^(\\d+)\\s+files?\\s+changed$', '$1 tệp đã thay đổi', 'i'],
    ['^(\\d+)\\s+of\\s+(\\d+)\\s+tasks\\s+done$', 'Đã xong $1 / $2 tác vụ', ''],
    ['^(\\d+)\\s+tasks?\\s+running$', '$1 tác vụ đang chạy', ''],
    ['^(\\d+)\\s+pinned\\s+conversations?$', '$1 hội thoại đã ghim', ''],
    ['^(\\d+)\\s+projects?$', '$1 dự án', ''],
    ['^Show\\s+(\\d+)\\s+more$', 'Hiển thị thêm $1', 'i'],
    ['^last\\s+seen\\s+(\\d+\\s*[smhd])\\s+ago$', { parts: ['hoạt động ', { duration: { group: 1 } }, ' trước'] }, 'i'],
    ['^Version\\s+(\\d[\\w.-]*)$', 'Phiên bản $1', '']
  ]),
  'pt-BR': p([
    ['^Resets in (.+)$', { parts: ['Redefine em ', { duration: { group: 1 } }] }, ''],
    ['^(\\d+(?:\\.\\d+)?)%\\s+left$', '$1% restante', 'i'],
    ['^(\\d+)\\s+files?\\s+changed$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'arquivo alterado', no: 'arquivos alterados' }] }, 'i'],
    ['^(\\d+)\\s+of\\s+(\\d+)\\s+tasks\\s+done$', '$1 de $2 tarefas concluídas', ''],
    ['^(\\d+)\\s+tasks?\\s+running$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'tarefa em execução', no: 'tarefas em execução' }] }, 'i'],
    ['^(\\d+)\\s+pinned\\s+conversations?$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'conversa fixada', no: 'conversas fixadas' }] }, 'i'],
    ['^(\\d+)\\s+projects?$', { parts: [{ group: 1 }, ' ', { when: { equals: [{ group: 1 }, '1'] }, yes: 'projeto', no: 'projetos' }] }, 'i'],
    ['^Show\\s+(\\d+)\\s+more$', 'Mostrar mais $1', 'i'],
    ['^last\\s+seen\\s+(\\d+\\s*[smhd])\\s+ago$', { parts: ['visto há ', { duration: { group: 1 } }] }, 'i'],
    ['^Version\\s+(\\d[\\w.-]*)$', 'Versão $1', '']
  ]),
  tr: p([
    ['^Resets in (.+)$', { parts: [{ duration: { group: 1 } }, ' içinde sıfırlanır'] }, ''],
    ['^(\\d+(?:\\.\\d+)?)%\\s+left$', '%$1 kaldı', 'i'],
    ['^(\\d+)\\s+files?\\s+changed$', '$1 dosya değişti', 'i'],
    ['^(\\d+)\\s+of\\s+(\\d+)\\s+tasks\\s+done$', '$1 / $2 görev tamamlandı', ''],
    ['^(\\d+)\\s+tasks?\\s+running$', '$1 görev çalışıyor', ''],
    ['^(\\d+)\\s+pinned\\s+conversations?$', '$1 sabitlenmiş sohbet', ''],
    ['^(\\d+)\\s+projects?$', '$1 proje', ''],
    ['^Show\\s+(\\d+)\\s+more$', '$1 tane daha göster', 'i'],
    ['^last\\s+seen\\s+(\\d+\\s*[smhd])\\s+ago$', { parts: [{ duration: { group: 1 } }, ' önce görüldü'] }, 'i'],
    ['^Version\\s+(\\d[\\w.-]*)$', 'Sürüm $1', '']
  ]),
  th: p([
    ['^Resets in (.+)$', { parts: ['รีเซ็ตใน ', { duration: { group: 1 } }] }, ''],
    ['^(\\d+(?:\\.\\d+)?)%\\s+left$', 'เหลือ $1%', 'i'],
    ['^(\\d+)\\s+files?\\s+changed$', 'เปลี่ยนแปลง $1 ไฟล์', 'i'],
    ['^(\\d+)\\s+of\\s+(\\d+)\\s+tasks\\s+done$', 'เสร็จสิ้น $1 จาก $2 งาน', ''],
    ['^(\\d+)\\s+tasks?\\s+running$', 'กำลังทำงาน $1 งาน', ''],
    ['^(\\d+)\\s+pinned\\s+conversations?$', 'บทสนทนาที่ปักหมุด $1 รายการ', ''],
    ['^(\\d+)\\s+projects?$', '$1 โปรเจกต์', ''],
    ['^Show\\s+(\\d+)\\s+more$', 'แสดงเพิ่มอีก $1', 'i'],
    ['^last\\s+seen\\s+(\\d+\\s*[smhd])\\s+ago$', { parts: ['เห็นเมื่อ ', { duration: { group: 1 } }, 'ที่แล้ว'] }, 'i'],
    ['^Version\\s+(\\d[\\w.-]*)$', 'เวอร์ชัน $1', '']
  ])
});
