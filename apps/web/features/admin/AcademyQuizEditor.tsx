"use client";
import { useState } from "react";
import styles from "./admin.module.css";
type Question = {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
};
export default function AcademyQuizEditor({ initial }: { initial: unknown }) {
  const [questions, setQuestions] = useState<Question[]>(() =>
    Array.isArray(initial) ? initial : [],
  );
  const update = (i: number, value: Partial<Question>) =>
    setQuestions((q) => q.map((x, j) => (j === i ? { ...x, ...value } : x)));
  return (
    <div className={styles.field}>
      <h3>Câu hỏi trắc nghiệm</h3>
      <p>
        Bỏ trống để dùng bài tự luận. Đáp án đúng được lưu riêng, học viên chỉ
        nhận kết quả sau khi nộp.
      </p>
      <input type="hidden" name="quiz" value={JSON.stringify(questions)} />
      {questions.map((q, i) => (
        <section key={q.id} className={styles.command}>
          <h4>Câu {i + 1}</h4>
          <label className={styles.field}>
            Nội dung câu hỏi
            <textarea
              required
              maxLength={2000}
              value={q.prompt}
              onChange={(e) => update(i, { prompt: e.target.value })}
            />
          </label>
          {q.options.map((a, j) => (
            <label key={j} className={styles.field}>
              Phương án {j + 1}
              <input
                required
                maxLength={1000}
                value={a}
                onChange={(e) =>
                  update(i, {
                    options: q.options.map((v, k) =>
                      k === j ? e.target.value : v,
                    ),
                  })
                }
              />
            </label>
          ))}
          <label className={styles.field}>
            Đáp án đúng
            <select
              aria-label={'Đáp án đúng câu '+(i+1)}
              required
              value={q.correctIndex < 0 ? "" : String(q.correctIndex)}
              onChange={(e) =>
                update(i, { correctIndex: Number(e.target.value) })
              }
            >
              <option value="">Chọn đáp án đúng</option>
              {q.options.map((_, j) => (
                <option key={j} value={j}>
                  Phương án {j + 1}
                </option>
              ))}
            </select>
          </label>
          <div className={styles.quizActions}>
            <button
              type="button"
              disabled={q.options.length >= 6}
              onClick={() => update(i, { options: [...q.options, ""] })}
            >
              Thêm phương án
            </button>
            <button
              type="button"
              disabled={q.options.length <= 2}
              onClick={() =>
                update(i, {
                  options: q.options.slice(0, -1),
                  correctIndex:
                    q.correctIndex === q.options.length - 1
                      ? -1
                      : q.correctIndex,
                })
              }
            >
              Bớt phương án cuối
            </button>
            <button
              type="button"
              onClick={() => setQuestions((x) => x.filter((_, j) => j !== i))}
            >
              Bỏ câu hỏi này
            </button>
          </div>
        </section>
      ))}
      <button
        type="button"
        disabled={questions.length >= 30}
        onClick={() =>
          setQuestions((q) => [
            ...q,
            {
              id: crypto.randomUUID(),
              prompt: "",
              options: ["", ""],
              correctIndex: -1,
            },
          ])
        }
      >
        Thêm câu hỏi
      </button>
    </div>
  );
}
