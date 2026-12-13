import React from "react";
import {
  BookOpen,
  Compass,
  Flag,
  Headphones,
  Sparkles,
  Trophy,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import ShibaMascot from "../mascot/ShibaMascot";
import { roadmapDay } from "../../data/jlptRoadmap";
import { dailyExercises } from "../../data/roadmapExercises";
import type { JLPTLevel, StudyRoadmapConfig } from "../../types";
import "./journeyTrail.css";

const positions = [25, 70, 32, 72, 28, 65, 40];
const icons = [BookOpen, Compass, Headphones, Sparkles, Flag];
const poses = [
  "study",
  "adventure",
  "listening",
  "thinking",
  "encourage",
  "trophy",
] as const;
const PASS_RATE = 0.7; // shortcut: ngưỡng đạt cố định 70%, cho chỉnh khi có yêu cầu
// Đọc bài làm đã lưu của RoadmapClassroom (cùng khóa localStorage) để hiện kết quả trên ô ngày.
function dayStat(storageKey: string, level: JLPTLevel, day: number) {
  const qs = dailyExercises(level, day);
  let answered = 0, correct = 0, graded = false;
  try {
    const v = JSON.parse(localStorage.getItem(`roadmap-exercises-v1:${storageKey}:${level}:${day}`) || "null");
    if (v?.answers) {
      for (const q of qs) {
        if (Number.isInteger(v.answers[q.id])) answered++;
        if (v.answers[q.id] === q.correctIndex) correct++;
      }
      graded = !!v.graded && answered === qs.length && qs.length > 0;
    }
  } catch { /* storage blocked: ô ngày hiện như chưa làm */ }
  return { total: qs.length, answered, correct, graded };
}
export default function JourneyTrail({
  level,
  storageKey,
  plan,
  selectedDay,
  celebrate,
  onSelect,
  onPractice,
}: {
  level: JLPTLevel;
  storageKey: string;
  plan: StudyRoadmapConfig;
  selectedDay: number;
  celebrate: boolean;
  onSelect: (day: number) => void;
  onPractice: (day: number) => void;
}) {
  const week = Math.floor((selectedDay - 1) / 7);
  const first = week * 7 + 1;
  const last = Math.min(first + 6, plan.durationDays);
  const days = Array.from({ length: last - first + 1 }, (_, i) =>
    roadmapDay(level, plan.durationDays, first + i),
  );
  const selected = roadmapDay(level, plan.durationDays, selectedDay);
  const height = days.length * 125 + 140;
  const points = days.map((_, i) => [positions[i], 95 + i * 125]);
  const index = selectedDay - first;
  return (
    <section
      className={`journey-trail trail-daily-map ${celebrate ? "trail-celebrating" : ""}`}
      aria-label={`Bản đồ từng ngày ${level}`}
    >
      <nav className="trail-week-nav" aria-label="Chọn tuần học">
        <button
          aria-label="Tuần trước"
          disabled={first === 1}
          onClick={() => onSelect(Math.max(1, first - 7))}
        >
          <ChevronLeft size={18} />
        </button>
        <label>
          Tuần{" "}
          <select
            aria-label="Tuần trên bản đồ"
            value={week}
            onChange={(event) => onSelect(Number(event.target.value) * 7 + 1)}
          >
            {Array.from(
              { length: Math.ceil(plan.durationDays / 7) },
              (_, i) => (
                <option key={i} value={i}>
                  {i + 1} · Ngày {i * 7 + 1}–
                  {Math.min(i * 7 + 7, plan.durationDays)}
                </option>
              ),
            )}
          </select>
        </label>
        <button
          aria-label="Tuần sau"
          disabled={last === plan.durationDays}
          onClick={() => onSelect(last + 1)}
        >
          <ChevronRight size={18} />
        </button>
      </nav>
      <div className="trail-layout">
        <div className="trail-landscape" style={{ height }}>
          <div className="trail-cloud cloud-one" aria-hidden="true" />
          <div className="trail-cloud cloud-two" aria-hidden="true" />
          <div className="trail-mountain mountain-one" aria-hidden="true" />
          <div className="trail-mountain mountain-two" aria-hidden="true" />
          <svg
            className="trail-road"
            viewBox={`0 0 700 ${height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {points.slice(0, -1).map(([x, y], i) => {
              const [nx, ny] = points[i + 1];
              const mid = (y + ny) / 2;
              const path = `M ${x * 7} ${y} C ${x * 7} ${mid}, ${nx * 7} ${mid}, ${nx * 7} ${ny}`;
              return (
                <g key={i}>
                  <path className="trail-road-shadow" d={path} />
                  <path className="trail-road-base" d={path} />
                  <path
                    className={`trail-road-dots ${plan.completedDays.includes(days[i].day) ? "road-traveled" : ""}`}
                    d={path}
                  />
                </g>
              );
            })}
          </svg>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <span
              key={i}
              className={`trail-scenery scenery-${i}`}
              aria-hidden="true"
            >
              {i % 3 === 0 ? "✿" : i % 3 === 1 ? "✦" : "♧"}
            </span>
          ))}
          {days.map((day, i) => {
            const done = plan.completedDays.includes(day.day);
            const Icon = day.checkpoint
              ? Trophy
              : icons[(day.day - 1) % icons.length];
            const st = dayStat(storageKey, level, day.day);
            const rate = st.total ? st.correct / st.total : 0;
            const current = day.day === plan.currentDay;
            // Ngày đã xong luôn hiện xanh (trừ khi chấm chưa đạt); vàng chỉ dành cho ngày đang làm dở.
            const tone = st.graded
              ? rate >= PASS_RATE ? "stop-pass" : "stop-fail"
              : done ? "" : st.answered ? "stop-progress" : "";
            const status = st.graded
              ? `Đúng ${Math.round(rate * 100)}% · ${rate >= PASS_RATE ? "Đạt" : "Chưa đạt"}`
              : done
                ? "Đã hoàn thành"
                : st.answered
                  ? `Đã làm ${st.answered}/${st.total} câu`
                  : current ? "Bắt đầu nào" : day.checkpoint ? "Mốc kiểm tra" : "Chưa làm";
            return (
              <button
                key={`${level}-${day.day}`}
                className={`trail-stop ${tone} ${done ? "stop-complete" : ""} ${current ? "stop-current" : ""} ${!done && !current && !st.answered ? "stop-upcoming" : ""} ${day.day === selectedDay ? "stop-selected" : ""}`}
                style={
                  {
                    left: `${points[i][0]}%`,
                    top: points[i][1],
                    "--stop-delay": `${i * 60}ms`,
                  } as React.CSSProperties
                }
                aria-label={`Ngày ${day.day}: ${day.chapter.name}, ${done ? "đã hoàn thành" : day.checkpoint ? "kiểm tra cuối chặng" : "chưa hoàn thành"}`}
                aria-pressed={day.day === selectedDay}
                onClick={() => onPractice(day.day)}
              >
                {current && <span className="trail-stop-today">Hôm nay</span>}
                <span className="trail-stop-orbit" />
                <span className="trail-stop-medal">
                  {done ? <Check size={30} /> : <Icon size={30} />}
                  <small>{day.day}</small>
                </span>
                <span className="trail-stop-label">
                  <b>Ngày {day.day}</b>
                  <span>{status}</span>
                </span>
              </button>
            );
          })}
          <div
            className="trail-traveler"
            aria-hidden="true"
            style={{
              left: `${points[index][0] + (index % 2 === 0 ? 19 : -20)}%`,
              top: points[index][1] - 35,
            }}
          >
            <ShibaMascot
              pose={celebrate ? "celebration" : poses[selected.index]}
              size={78}
              animated={false}
            />
            <span>いっしょに！</span>
          </div>
          <div className="trail-finish" aria-hidden="true">
            ✿{" "}
            <b>
              Ngày {first}–{last}
            </b>{" "}
            ✿
          </div>
        </div>
      </div>
    </section>
  );
}
