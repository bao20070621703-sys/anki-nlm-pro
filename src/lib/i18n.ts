import { AppLanguage, EntryType, RatingLevel } from './types';

export const UI_TEXT = {
  vi: {
    brandSub: 'Flashcard Cambridge & CEFR',
    tabStudy: 'Học tập',
    tabLibrary: 'Thư viện',
    btnImport: 'Nhập từ',
    localMode: 'Local',
    signInGoogle: 'Đăng nhập Google',
    // Study View
    topicLabel: 'Chủ đề:',
    allTopics: 'Toàn bộ chủ đề',
    entryTypeLabel: 'Loại:',
    allTypes: 'Tất cả loại',
    turnScaleLabel: 'Số lượt ôn:',
    fullSet: 'Đủ bộ',
    turnsUnit: 'lượt',
    turnProgress: 'Lượt',
    uniqueWordsStudied: 'từ khác nhau',
    emptyTopicTitle: 'Chưa có từ vựng nào phù hợp bộ lọc',
    emptyTopicDesc:
      'Hãy dán danh sách từ, thành ngữ, cụm động từ hoặc tải file .docx / .txt để hệ thống tự động tra cứu và phân loại chủ đề.',
    addBulkBtn: 'Thêm từ hàng loạt ngay',
    // Rating buttons
    rateUnlearned: 'Chưa thuộc',
    rateSomewhat: 'Tạm nhớ',
    rateMastered: 'Đã thuộc',
    repeatSoon: 'Lặp lại nhiều hơn',
    reviewIn: 'Ôn lại sau',
    suggested: 'Gợi ý',
    shortcutsHint: 'Phím tắt: Space lật thẻ • 1 / 2 / 3 chọn mức • A nghe phát âm',
    // Session Report
    sessionDoneTitle: 'Hoàn thành phiên ôn tập!',
    sessionDoneSub: 'Báo cáo chi tiết từng từ và mức độ tiến bộ của bạn trong lượt học này.',
    statTotalTurns: 'Tổng lượt ôn',
    statUniqueWords: 'Số từ khác nhau',
    statImproved: 'Từ có tiến bộ',
    reportWordCol: 'Từ / Cụm từ',
    reportHistoryCol: 'Quá trình chọn',
    reportProgressCol: 'Mức độ tiến bộ',
    progressImproved: 'Tiến bộ rõ rệt',
    progressMastered: 'Nắm vững',
    progressSteady: 'Ổn định',
    progressNeedsWork: 'Cần ôn thêm',
    studyAgainBtn: 'Học lượt mới',
    addMoreWordsBtn: 'Thêm từ mới',
    // Guest Mode
    guestBannerTitle: 'Chế độ Khách (Không lưu dữ liệu)',
    guestBannerDesc:
      'Mọi từ bạn thêm và lượt ôn tập sẽ bị XOÁ SẠCH khi thoát hoặc tải lại trang. Tiến trình học theo thời gian đã bị khoá.',
    guestSignInCta: 'Đăng nhập để lưu',
    guestLockedDailyTitle: 'Bảng tiến trình học tập theo ngày đã bị khoá ở chế độ Khách',
    guestLockedDailyDesc:
      'Đăng nhập bằng Google hoặc Email để lưu số từ khác nhau đã ôn mỗi ngày, chuỗi ngày học (streak) và đồng bộ giữa máy tính với điện thoại.',
    guestSessionOnly: 'Chỉ ôn trực tiếp (Guest)',
    // Daily Progress Board
    dailyBoardTitle: 'Tiến trình học tập mỗi ngày',
    dailyBoardSub: 'Đếm số từ vựng khác nhau đã ôn mỗi ngày (không tính lượt lặp lại)',
    todayLabel: 'Hôm nay',
    streakLabel: 'Chuỗi ngày',
    daysUnit: 'ngày',
    last7DaysTotal: '7 ngày qua',
    wordsUnit: 'từ',
    // Flashcard 3D
    listenAudio: 'Nghe phát âm (A)',
    newCard: 'Thẻ mới',
    reviewedTimes: 'Đã ôn',
    timesUnit: 'lần',
    flipHint: 'Ấn vào thẻ để xem nghĩa (Space)',
    flipBackHint: 'Ấn thẻ để lật lại',
    viMeaning: 'Nghĩa tiếng Việt',
    enMeaning: 'Nghĩa tiếng Anh',
    exampleLabel: 'Ví dụ áp dụng',
    noViMeaning: 'Chưa có nghĩa tiếng Việt.',
    noEnMeaning: 'Chưa có định nghĩa tiếng Anh.',
    noExample: 'Chưa có câu ví dụ.',
    openCambridge: 'Mở Cambridge Dictionary',
    editCardTooltip: 'Chỉnh sửa thẻ',
    // Library
    libraryTitle: 'Thư viện Trường từ vựng theo Chủ đề',
    librarySub: 'Hệ thống tự động gom nhóm từ đơn, phrasal verb, idiom và phrase vào từng chủ đề.',
    autoClassifyBtn: 'Tự phân loại lại',
    newTopicPlaceholder: 'Tên chủ đề mới...',
    createTopicBtn: 'Tạo chủ đề',
    renameTopicTooltip: 'Đổi tên chủ đề',
    studyThisTopic: 'Ôn chủ đề này',
    backToTopics: 'Quay lại danh sách chủ đề',
    viewAllCards: 'Xem toàn bộ từ vựng',
    backupTitle: 'Sao lưu',
    exportJson: 'Xuất JSON',
    importJson: 'Khôi phục JSON',
    searchPlaceholder: 'Tìm từ vựng, cụm từ, nghĩa Việt hoặc nghĩa Anh...',
    allCefr: 'Mọi CEFR',
    allStatus: 'Mọi trạng thái',
    statusNew: 'Thẻ mới',
    noMatchingCards: 'Không tìm thấy thẻ nào phù hợp bộ lọc.',
    confirmDeleteCard: 'Xoá thẻ',
    confirmDeleteTopic: 'Xoá chủ đề này? Các thẻ bên trong sẽ được chuyển về Từ vựng Tổng hợp.',
    // Entry types
    entryTypes: {
      word: 'Từ đơn',
      phrasal_verb: 'Phrasal Verb',
      idiom: 'Idiom',
      phrase: 'Phrase',
    } as Record<EntryType, string>,
    ratings: {
      unlearned: 'Chưa thuộc',
      somewhat: 'Tạm nhớ',
      mastered: 'Đã thuộc',
    } as Record<RatingLevel, string>,
    // Import Modal
    importTitle: 'Nhập từ vựng, Idiom & Phrase thông minh',
    importSub:
      'Tự nhận diện từ đơn / phrasal verb / idiom / phrase, tự tra nghĩa còn thiếu và phân loại chủ đề.',
    tabPaste: 'Dán danh sách',
    tabFile: 'Tải file (.docx/.txt)',
    tabSingle: 'Nhập từng mục',
    autoTopicOption: '✨ Tự động phân loại chủ đề',
    pasteSampleBtn: 'Dán ví dụ mẫu',
    importSubmit: 'Nhập & Tự động phân loại',
    saveCardBtn: 'Lưu vào thư viện',
    closeBtn: 'Đóng',
  },
  en: {
    brandSub: 'Cambridge & CEFR Flashcards',
    tabStudy: 'Study',
    tabLibrary: 'Library',
    btnImport: 'Import',
    localMode: 'Local',
    signInGoogle: 'Sign in with Google',
    // Study View
    topicLabel: 'Topic:',
    allTopics: 'All Topics',
    entryTypeLabel: 'Type:',
    allTypes: 'All Types',
    turnScaleLabel: 'Session turns:',
    fullSet: 'Full set',
    turnsUnit: 'turns',
    turnProgress: 'Turn',
    uniqueWordsStudied: 'unique items',
    emptyTopicTitle: 'No flashcards match this filter',
    emptyTopicDesc:
      'Paste a list of words, idioms, phrasal verbs, or upload a .docx / .txt file to auto-lookup and categorize them into topics.',
    addBulkBtn: 'Bulk Import Now',
    // Rating buttons
    rateUnlearned: 'Not Learned',
    rateSomewhat: 'Somewhat',
    rateMastered: 'Mastered',
    repeatSoon: 'Repeat more often',
    reviewIn: 'Review in',
    suggested: 'Suggested',
    shortcutsHint: 'Shortcuts: Space flip • 1 / 2 / 3 rate • A play audio',
    // Session Report
    sessionDoneTitle: 'Study Session Complete!',
    sessionDoneSub: 'Detailed breakdown of your selections and progress for every item.',
    statTotalTurns: 'Total Turns',
    statUniqueWords: 'Unique Items',
    statImproved: 'Improved Items',
    reportWordCol: 'Word / Expression',
    reportHistoryCol: 'Rating History',
    reportProgressCol: 'Progress',
    progressImproved: 'Improved',
    progressMastered: 'Mastered',
    progressSteady: 'Steady',
    progressNeedsWork: 'Needs Review',
    studyAgainBtn: 'Start New Session',
    addMoreWordsBtn: 'Add More Words',
    // Guest Mode
    guestBannerTitle: 'Guest Mode (No Data Saved)',
    guestBannerDesc:
      'All added words and review progress will be WIPED when you leave or refresh. Time-based progress tracking is disabled.',
    guestSignInCta: 'Sign in to save',
    guestLockedDailyTitle: 'Daily progress tracking is disabled in Guest Mode',
    guestLockedDailyDesc:
      'Sign in with Google or Email to track distinct words studied each day, build streaks, and sync across desktop and mobile.',
    guestSessionOnly: 'Session only (Guest)',
    // Daily Progress Board
    dailyBoardTitle: 'Daily Learning Progress',
    dailyBoardSub: 'Counts distinct vocabulary items reviewed each day (excluding repeats)',
    todayLabel: 'Today',
    streakLabel: 'Streak',
    daysUnit: 'days',
    last7DaysTotal: 'Last 7 days',
    wordsUnit: 'items',
    // Flashcard 3D
    listenAudio: 'Pronounce (A)',
    newCard: 'New card',
    reviewedTimes: 'Reviewed',
    timesUnit: 'times',
    flipHint: 'Click card to flip (Space)',
    flipBackHint: 'Click card to flip back',
    viMeaning: 'Vietnamese Meaning',
    enMeaning: 'English Definition',
    exampleLabel: 'Example Sentence',
    noViMeaning: 'No Vietnamese meaning yet.',
    noEnMeaning: 'No English definition yet.',
    noExample: 'No example sentence yet.',
    openCambridge: 'Open Cambridge Dictionary',
    editCardTooltip: 'Edit card',
    // Library
    libraryTitle: 'Vocabulary Fields by Topic',
    librarySub: 'Automatically organizes words, phrasal verbs, idioms, and phrases into visual topics.',
    autoClassifyBtn: 'Auto-Classify All',
    newTopicPlaceholder: 'New topic name...',
    createTopicBtn: 'Create Topic',
    renameTopicTooltip: 'Rename topic',
    studyThisTopic: 'Study Topic',
    backToTopics: 'Back to Topics',
    viewAllCards: 'View All Items',
    backupTitle: 'Backup',
    exportJson: 'Export JSON',
    importJson: 'Restore JSON',
    searchPlaceholder: 'Search words, phrases, English or Vietnamese meanings...',
    allCefr: 'All CEFR',
    allStatus: 'All Status',
    statusNew: 'New',
    noMatchingCards: 'No cards match your current filters.',
    confirmDeleteCard: 'Delete card',
    confirmDeleteTopic: 'Delete this topic? Its cards will be moved to General Vocabulary.',
    // Entry types
    entryTypes: {
      word: 'Word',
      phrasal_verb: 'Phrasal Verb',
      idiom: 'Idiom',
      phrase: 'Phrase',
    } as Record<EntryType, string>,
    ratings: {
      unlearned: 'Not Learned',
      somewhat: 'Somewhat',
      mastered: 'Mastered',
    } as Record<RatingLevel, string>,
    // Import Modal
    importTitle: 'Smart Import: Words, Idioms & Phrases',
    importSub:
      'Auto-detects words, phrasal verbs, idioms & phrases, fills missing definitions, and classifies topics.',
    tabPaste: 'Paste List',
    tabFile: 'Upload (.docx/.txt)',
    tabSingle: 'Add Single',
    autoTopicOption: '✨ Auto-classify topic',
    pasteSampleBtn: 'Paste Sample',
    importSubmit: 'Import & Auto-Classify',
    saveCardBtn: 'Save to Library',
    closeBtn: 'Close',
  },
} as const;

export function getEntryTypeBadgeClasses(type: EntryType): string {
  switch (type) {
    case 'phrasal_verb':
      return 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60';
    case 'idiom':
      return 'bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200 dark:bg-fuchsia-950/60 dark:text-fuchsia-300 dark:border-fuchsia-800/60';
    case 'phrase':
      return 'bg-violet-100 text-violet-800 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/60';
    default:
      return 'bg-stone-100 text-stone-600 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700';
  }
}

export function getTodayDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
