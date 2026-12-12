'use client';

import React, { useMemo } from 'react';
import { CalendarDays, Flame, BarChart3 } from 'lucide-react';
import { getTodayDateKey, UI_TEXT } from '@/lib/i18n';
import { AppLanguage, DailyStudyLog } from '@/lib/types';

interface DailyProgressBoardProps {
  dailyLogs: Record<string, DailyStudyLog>;
  lang: AppLanguage;
}

const WEEKDAYS_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function DailyProgressBoard({ dailyLogs, lang }: DailyProgressBoardProps) {
  const t = UI_TEXT[lang];

  const stats = useMemo(() => {
    const today = new Date();
    const days: { dateKey: string; label: string; count: number; isToday: boolean }[] = [];

    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const dateKey = getTodayDateKey(d);
      const count = dailyLogs[dateKey]?.cardIds?.length || 0;
      const isToday = offset === 0;
      const weekday = lang === 'en' ? WEEKDAYS_EN[d.getDay()] : WEEKDAYS_VI[d.getDay()];
      days.push({
        dateKey,
        label: isToday ? t.todayLabel : weekday,
        count,
        isToday,
      });
    }

    const todayKey = getTodayDateKey(today);
    const todayCount = dailyLogs[todayKey]?.cardIds?.length || 0;

    // Compute consecutive-day streak ending today (or yesterday if today is still 0)
    let streak = 0;
    const cursor = new Date(today);
    if (todayCount === 0) {
      cursor.setDate(cursor.getDate() - 1);
    }
    for (let i = 0; i < 365; i += 1) {
      const key = getTodayDateKey(cursor);
      if ((dailyLogs[key]?.cardIds?.length || 0) > 0) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    const total7DaysUnique = new Set<string>();
    for (const day of days) {
      for (const id of dailyLogs[day.dateKey]?.cardIds || []) {
        total7DaysUnique.add(id);
      }
    }

    const maxCount = Math.max(...days.map((d) => d.count), 5);

    return {
      days,
      todayCount,
      streak,
      total7DaysCount: total7DaysUnique.size,
      maxCount,
    };
  }, [dailyLogs, lang, t.todayLabel]);

  return (
    <section className="max-w-2xl mx-auto rounded-3xl bg-white dark:bg-[#181b22] border border-stone-200/80 dark:border-stone-800 p-5 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-stone-900 dark:text-stone-50 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>{t.dailyBoardTitle}</span>
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">{t.dailyBoardSub}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-100 dark:border-indigo-900/50 text-xs font-bold text-indigo-700 dark:text-indigo-300">
            <CalendarDays className="w-3.5 h-3.5" />
            <span>
              {t.todayLabel}: {stats.todayCount} {t.wordsUnit}
            </span>
          </div>
          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-100 dark:border-amber-900/50 text-xs font-bold text-amber-700 dark:text-amber-300">
            <Flame className="w-3.5 h-3.5" />
            <span>
              {stats.streak} {t.daysUnit}
            </span>
          </div>
        </div>
      </div>

      {/* 7-day bar chart */}
      <div className="grid grid-cols-7 gap-2 items-end pt-2">
        {stats.days.map((day) => {
          const heightPct = day.count === 0 ? 8 : Math.max(16, Math.round((day.count / stats.maxCount) * 100));
          return (
            <div key={day.dateKey} className="flex flex-col items-center gap-1.5">
              <span
                className={`text-[11px] font-bold ${
                  day.count > 0
                    ? 'text-indigo-700 dark:text-indigo-300'
                    : 'text-stone-400 dark:text-stone-600'
                }`}
              >
                {day.count}
              </span>
              <div className="w-full h-20 rounded-xl bg-stone-100 dark:bg-stone-900/80 flex items-end p-1 overflow-hidden">
                <div
                  className={`w-full rounded-lg transition-all duration-300 ${
                    day.isToday
                      ? 'bg-gradient-to-t from-indigo-600 to-violet-500'
                      : day.count > 0
                        ? 'bg-indigo-400/80 dark:bg-indigo-600/80'
                        : 'bg-stone-200 dark:bg-stone-800'
                  }`}
                  style={{ height: `${heightPct}%` }}
                  title={`${day.dateKey}: ${day.count} ${t.wordsUnit}`}
                />
              </div>
              <span
                className={`text-[11px] font-semibold truncate max-w-full ${
                  day.isToday
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
              >
                {day.label}
              </span>
            </div>
          );
        })}
      </div>

      <div className="text-[11px] text-stone-400 dark:text-stone-500 flex items-center justify-between pt-1 border-t border-stone-100 dark:border-stone-800/80">
        <span>
          {t.last7DaysTotal}: <strong className="text-stone-700 dark:text-stone-300">{stats.total7DaysCount}</strong> {t.uniqueWordsStudied}
        </span>
        <span>{stats.days[0]?.dateKey.slice(5)} → {stats.days[6]?.dateKey.slice(5)}</span>
      </div>
    </section>
  );
}
