"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

type Phase = "setup" | "quiz" | "done";

type QuizConfig = {
  minTable: number;
  maxTable: number;
  questionCount: number;
};

type Question = {
  left: number;
  right: number;
};

type Attempt = {
  question: Question;
  expected: number;
  userAnswer: number | null;
  correct: boolean;
  reason: "correct" | "wrong" | "timeout";
  timeTakenMs: number;
};

const QUESTION_TIME_LIMIT_MS = 10_000;
const CORRECT_FEEDBACK_MS = 900;
const INCORRECT_FEEDBACK_MS = 2600;
const TABLE_MIN = 1;
const TABLE_END_MAX = 1000;
const TABLE_MULTIPLIER_MIN = 1;
const TABLE_MULTIPLIER_MAX = 10;

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function buildQuestions(config: QuizConfig): Question[] {
  return Array.from({ length: config.questionCount }, () => ({
    left: randomInt(config.minTable, config.maxTable),
    right: randomInt(TABLE_MULTIPLIER_MIN, TABLE_MULTIPLIER_MAX),
  }));
}

export default function Home() {
  const [phase, setPhase] = useState<Phase>("setup");

  const [minTableInput, setMinTableInput] = useState("2");
  const [maxTableInput, setMaxTableInput] = useState("5");
  const [questionCountInput, setQuestionCountInput] = useState("10");
  const [formError, setFormError] = useState("");

  const [config, setConfig] = useState<QuizConfig | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answerInput, setAnswerInput] = useState("");
  const [feedback, setFeedback] = useState("");
  const [locked, setLocked] = useState(false);

  const startedAtRef = useRef<number>(0);
  const attemptCommittedRef = useRef(false);
  const answerInputRef = useRef<HTMLInputElement | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(10);

  const currentQuestion = questions[currentIndex];

  const wrongPositions = useMemo(
    () =>
      new Set(
        attempts
          .filter((attempt) => !attempt.correct)
          .map((attempt) => `${attempt.question.left}-${attempt.question.right}`)
      ),
    [attempts]
  );

  const wrongCount = attempts.filter((attempt) => !attempt.correct).length;
  const correctCount = attempts.length - wrongCount;
  const resultMinTable = config?.minTable ?? TABLE_MIN;
  const resultMaxTable = config?.maxTable ?? TABLE_MAX;
  const resultRowRange = Array.from(
    { length: resultMaxTable - resultMinTable + 1 },
    (_, idx) => resultMinTable + idx
  );
  const resultColumnRange = Array.from(
    { length: TABLE_MULTIPLIER_MAX - TABLE_MULTIPLIER_MIN + 1 },
    (_, idx) => TABLE_MULTIPLIER_MIN + idx
  );

  function startQuiz(nextConfig: QuizConfig) {
    const generatedQuestions = buildQuestions(nextConfig);
    setConfig(nextConfig);
    setQuestions(generatedQuestions);
    setAttempts([]);
    setCurrentIndex(0);
    setAnswerInput("");
    setFeedback("");
    setLocked(false);
    setSecondsLeft(10);
    startedAtRef.current = Date.now();
    setPhase("quiz");
  }

  function onStartSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const minTable = Number(minTableInput);
    const maxTable = Number(maxTableInput);
    const questionCount = Number(questionCountInput);

    if (
      Number.isNaN(minTable) ||
      Number.isNaN(maxTable) ||
      Number.isNaN(questionCount)
    ) {
      setFormError("Please enter valid numbers.");
      return;
    }

    if (minTable < TABLE_MIN || maxTable > TABLE_END_MAX || minTable > maxTable) {
      setFormError(
        "Table range must be between 1 and 1000, and start cannot be greater than end."
      );
      return;
    }

    if (questionCount < 1 || questionCount > 100) {
      setFormError("Question count must be between 1 and 1000.");
      return;
    }

    setFormError("");
    startQuiz({ minTable, maxTable, questionCount });
  }

  const registerAttempt = useCallback(
    function registerAttempt(
      userAnswer: number | null,
      reason: Attempt["reason"],
      forcedElapsedMs?: number
    ) {
      if (!currentQuestion || locked || attemptCommittedRef.current) {
        return;
      }

      attemptCommittedRef.current = true;

      const expected = currentQuestion.left * currentQuestion.right;
      const elapsedMs =
        forcedElapsedMs ?? Math.max(0, Date.now() - startedAtRef.current);
      const correct = reason === "correct";

      const nextAttempt: Attempt = {
        question: currentQuestion,
        expected,
        userAnswer,
        correct,
        reason,
        timeTakenMs: elapsedMs,
      };

      setAttempts((prev) => [...prev, nextAttempt]);
      setLocked(true);

      if (reason === "correct") {
        setFeedback("Correct.");
      } else if (reason === "timeout") {
        setFeedback(`Took too long. Correct answer: ${expected}.`);
      } else {
        setFeedback(`Wrong. Correct answer: ${expected}.`);
      }

      const feedbackDelayMs =
        reason === "correct" ? CORRECT_FEEDBACK_MS : INCORRECT_FEEDBACK_MS;

      window.setTimeout(() => {
        const isLastQuestion = currentIndex >= questions.length - 1;
        if (isLastQuestion) {
          setPhase("done");
        } else {
          setCurrentIndex((prev) => prev + 1);
        }
        setAnswerInput("");
        setFeedback("");
        setLocked(false);
        startedAtRef.current = Date.now();
        setSecondsLeft(10);
      }, feedbackDelayMs);
    },
    [currentIndex, currentQuestion, locked, questions.length]
  );

  useEffect(() => {
    if (phase !== "quiz" || locked || !currentQuestion) {
      return;
    }

    startedAtRef.current = Date.now();
    attemptCommittedRef.current = false;

    const interval = window.setInterval(() => {
      const elapsedMs = Date.now() - startedAtRef.current;
      const remaining = Math.max(0, QUESTION_TIME_LIMIT_MS - elapsedMs);
      setSecondsLeft(remaining / 1000);
    }, 100);

    const timeout = window.setTimeout(() => {
      registerAttempt(null, "timeout", QUESTION_TIME_LIMIT_MS);
    }, QUESTION_TIME_LIMIT_MS);

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [phase, currentQuestion, locked, registerAttempt]);

  useEffect(() => {
    if (phase !== "quiz" || locked || !currentQuestion) {
      return;
    }

    const frameId = window.requestAnimationFrame(() => {
      answerInputRef.current?.focus();
      answerInputRef.current?.select();
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [phase, currentIndex, locked, currentQuestion]);

  function onAnswerSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!currentQuestion || locked) {
      return;
    }

    const parsedAnswer = Number(answerInput);
    if (!Number.isFinite(parsedAnswer)) {
      setFeedback("Enter a valid number first.");
      return;
    }

    const expected = currentQuestion.left * currentQuestion.right;
    const reason: Attempt["reason"] =
      parsedAnswer === expected ? "correct" : "wrong";

    registerAttempt(parsedAnswer, reason);
  }

  if (phase === "setup") {
    return (
      <div className="min-h-screen bg-gradient-to-b from-amber-50 to-emerald-50 px-4 py-8">
        <main className="mx-auto w-full max-w-3xl rounded-3xl border border-emerald-200 bg-white p-6 shadow-lg sm:p-10">
          <h1 className="text-3xl font-bold text-emerald-900">Multiplication Table Learner</h1>
          <p className="mt-2 text-emerald-800">
            Choose your table range and question count. You get 10 seconds per question.
          </p>

          <form className="mt-8 grid gap-4 sm:grid-cols-3" onSubmit={onStartSubmit}>
            <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
              Start table
              <input
                type="number"
                min={1}
                max={TABLE_END_MAX}
                value={minTableInput}
                onChange={(event) => setMinTableInput(event.target.value)}
                className="rounded-xl border border-emerald-300 px-3 py-2 outline-none focus:border-emerald-500"
              />
            </label>

            <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
              End table
              <input
                type="number"
                min={1}
                max={TABLE_END_MAX}
                value={maxTableInput}
                onChange={(event) => setMaxTableInput(event.target.value)}
                className="rounded-xl border border-emerald-300 px-3 py-2 outline-none focus:border-emerald-500"
              />
            </label>

            <label className="flex flex-col gap-2 text-sm font-medium text-emerald-900">
              Number of questions
              <input
                type="number"
                min={1}
                max={100}
                value={questionCountInput}
                onChange={(event) => setQuestionCountInput(event.target.value)}
                className="rounded-xl border border-emerald-300 px-3 py-2 outline-none focus:border-emerald-500"
              />
            </label>

            <button
              type="submit"
              className="sm:col-span-3 rounded-xl bg-emerald-700 px-4 py-3 text-base font-semibold text-white transition hover:bg-emerald-600"
            >
              Start quiz
            </button>
          </form>

          {formError && (
            <p className="mt-4 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </p>
          )}
        </main>
      </div>
    );
  }

  if (phase === "quiz" && currentQuestion) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-amber-50 to-emerald-50 px-4 py-8">
        <main className="mx-auto w-full max-w-3xl rounded-3xl border border-emerald-200 bg-white p-6 shadow-lg sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-2 text-emerald-900">
            <h2 className="text-xl font-semibold">
              Question {currentIndex + 1} of {questions.length}
            </h2>
            <div className="rounded-full bg-emerald-100 px-4 py-2 text-sm font-semibold">
              {secondsLeft.toFixed(1)}s left
            </div>
          </div>

          <p className="mt-8 text-center text-5xl font-bold text-emerald-900">
            {currentQuestion.left} × {currentQuestion.right}
          </p>

          <form className="mt-8 flex flex-col gap-3 sm:flex-row" onSubmit={onAnswerSubmit}>
            <input
              ref={answerInputRef}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              disabled={locked}
              value={answerInput}
              onChange={(event) => setAnswerInput(event.target.value)}
              className="w-full rounded-xl border border-emerald-300 px-4 py-3 text-lg text-emerald-900 outline-none focus:border-emerald-500 disabled:bg-zinc-100"
              placeholder="Type your answer"
            />
            <button
              type="submit"
              disabled={locked}
              className="rounded-xl bg-emerald-700 px-6 py-3 font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-70"
            >
              Submit
            </button>
          </form>

          {feedback && (
            <p className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 font-medium text-amber-900">
              {feedback}
            </p>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-50 to-emerald-50 px-4 py-8">
      <main className="mx-auto w-full max-w-5xl rounded-3xl border border-emerald-200 bg-white p-6 shadow-lg sm:p-10">
        <h2 className="text-3xl font-bold text-emerald-900">Quiz complete</h2>
        <p className="mt-2 text-emerald-800">
          Score: {correctCount}/{attempts.length} correct
        </p>
        <p className="text-emerald-800">
          {wrongCount === 0
            ? "Great job. No weak spots found."
            : `You missed ${wrongCount} question${wrongCount === 1 ? "" : "s"}. Review the highlighted cells in the table below.`}
        </p>

        <div className="mt-8 overflow-x-auto rounded-2xl border border-emerald-200">
          <table className="w-full min-w-[640px] border-collapse text-center text-sm">
            <thead>
              <tr className="bg-emerald-100 text-emerald-900">
                <th className="border border-emerald-200 px-2 py-2">×</th>
                {resultColumnRange.map((n) => (
                  <th key={n} className="border border-emerald-200 px-2 py-2">
                    {n}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {resultRowRange.map((row) => (
                <tr key={row}>
                  <th className="border border-emerald-200 bg-emerald-50 px-2 py-2 text-emerald-900">
                    {row}
                  </th>
                  {resultColumnRange.map((col) => {
                    const key = `${row}-${col}`;
                    const isWeakSpot = wrongPositions.has(key);

                    return (
                      <td
                        key={key}
                        className={`border px-2 py-2 ${
                          isWeakSpot
                            ? "border-red-400 bg-red-100 font-bold text-red-800"
                            : "border-emerald-200 text-emerald-900"
                        }`}
                      >
                        {row * col}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {wrongCount > 0 && (
          <div className="mt-8 rounded-2xl border border-amber-300 bg-amber-50 p-4">
            <h3 className="text-lg font-semibold text-amber-900">Exact weak positions</h3>
            <ul className="mt-3 grid gap-2 text-sm text-amber-900 sm:grid-cols-2">
              {attempts
                .filter((attempt) => !attempt.correct)
                .map((attempt, idx) => (
                  <li key={`${attempt.question.left}-${attempt.question.right}-${idx}`}>
                    {attempt.question.left} × {attempt.question.right} = {attempt.expected} ({" "}
                    {attempt.reason === "timeout" ? "took too long" : "wrong answer"})
                  </li>
                ))}
            </ul>
          </div>
        )}

        <div className="mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              if (config) {
                startQuiz(config);
              }
            }}
            className="rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white transition hover:bg-emerald-600"
          >
            Retry same settings
          </button>
          <button
            type="button"
            onClick={() => setPhase("setup")}
            className="rounded-xl border border-emerald-300 px-5 py-3 font-semibold text-emerald-900"
          >
            Change settings
          </button>
        </div>
      </main>
    </div>
  );
}
