import { AppLanguage, Topic } from './types';

export const DEFAULT_TOPIC_ID = 'general-vocab';

export function createDefaultTopics(now: number = Date.now()): Topic[] {
  return [
    {
      id: 'work-business',
      nameVi: 'Công việc & Kinh doanh',
      nameEn: 'Work & Business',
      descriptionVi: 'Quản trị, sự nghiệp, hiệu suất và chiến lược nơi công sở.',
      descriptionEn: 'Management, career, productivity, and workplace strategy.',
      imageUrl: '/topics/work-business.svg',
      accentColor: '#4f46e5',
      isCustom: false,
      createdAt: now,
    },
    {
      id: 'technology-science',
      nameVi: 'Công nghệ & Khoa học',
      nameEn: 'Technology & Science',
      descriptionVi: 'Kỹ thuật số, đổi mới, thiết bị và nghiên cứu khoa học.',
      descriptionEn: 'Digital systems, innovation, devices, and scientific research.',
      imageUrl: '/topics/technology-science.svg',
      accentColor: '#0284c7',
      isCustom: false,
      createdAt: now,
    },
    {
      id: 'education-academic',
      nameVi: 'Học thuật & Giáo dục',
      nameEn: 'Education & Academic',
      descriptionVi: 'Tư duy phản biện, học tập, viết luận và nghiên cứu.',
      descriptionEn: 'Critical thinking, learning, essays, and academic discourse.',
      imageUrl: '/topics/education-academic.svg',
      accentColor: '#7c3aed',
      isCustom: false,
      createdAt: now,
    },
    {
      id: 'emotions-mindset',
      nameVi: 'Cảm xúc & Tư duy',
      nameEn: 'Emotions & Mindset',
      descriptionVi: 'Tâm lý, tính cách, thái độ sống và sức bật tinh thần.',
      descriptionEn: 'Psychology, character traits, attitude, and mental resilience.',
      imageUrl: '/topics/emotions-mindset.svg',
      accentColor: '#e11d48',
      isCustom: false,
      createdAt: now,
    },
    {
      id: 'daily-life',
      nameVi: 'Đời sống & Giao tiếp',
      nameEn: 'Daily Life & Communication',
      descriptionVi: 'Thói quen hằng ngày, lịch trình, hội thoại và tương tác.',
      descriptionEn: 'Everyday routines, schedules, conversations, and interactions.',
      imageUrl: '/topics/daily-life.svg',
      accentColor: '#d97706',
      isCustom: false,
      createdAt: now,
    },
    {
      id: 'society-culture',
      nameVi: 'Xã hội & Văn hoá',
      nameEn: 'Society & Culture',
      descriptionVi: 'Cộng đồng, truyền thông, nghệ thuật và xu hướng toàn cầu.',
      descriptionEn: 'Community, media, arts, and global cultural trends.',
      imageUrl: '/topics/society-culture.svg',
      accentColor: '#db2777',
      isCustom: false,
      createdAt: now,
    },
    {
      id: 'nature-environment',
      nameVi: 'Thiên nhiên & Môi trường',
      nameEn: 'Nature & Environment',
      descriptionVi: 'Sinh thái, khí hậu, bền vững và thế giới tự nhiên.',
      descriptionEn: 'Ecology, climate, sustainability, and the natural world.',
      imageUrl: '/topics/nature-environment.svg',
      accentColor: '#059669',
      isCustom: false,
      createdAt: now,
    },
    {
      id: 'idioms-expressions',
      nameVi: 'Thành ngữ & Cụm từ',
      nameEn: 'Idioms & Expressions',
      descriptionVi: 'Thành ngữ, cụm động từ và cách diễn đạt tự nhiên như người bản xứ.',
      descriptionEn: 'Natural idioms, phrasal verbs, and everyday native expressions.',
      imageUrl: '/topics/idioms-expressions.svg',
      accentColor: '#ea580c',
      isCustom: false,
      createdAt: now,
    },
    {
      id: DEFAULT_TOPIC_ID,
      nameVi: 'Từ vựng Tổng hợp',
      nameEn: 'General Vocabulary',
      descriptionVi: 'Các từ và cụm từ đa dụng xuất hiện trong nhiều ngữ cảnh khác nhau.',
      descriptionEn: 'Versatile words and phrases used across diverse contexts.',
      imageUrl: '/topics/general-vocab.svg',
      accentColor: '#475569',
      isCustom: false,
      createdAt: now,
    },
  ];
}

export function getTopicName(topic: Topic, lang: AppLanguage): string {
  return lang === 'en' ? topic.nameEn || topic.nameVi : topic.nameVi || topic.nameEn;
}

export function getTopicDescription(topic: Topic, lang: AppLanguage): string {
  return lang === 'en'
    ? topic.descriptionEn || topic.descriptionVi
    : topic.descriptionVi || topic.descriptionEn;
}
