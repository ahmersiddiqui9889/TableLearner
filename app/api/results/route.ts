import { NextRequest, NextResponse } from "next/server";
import { getQuizAnalytics, saveQuizResult, type QuizAttempt, type QuizConfig } from "@/lib/quiz-results";

export const dynamic = "force-dynamic";

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isQuizConfig(value: unknown): value is QuizConfig {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    isNumber(candidate.minTable) &&
    isNumber(candidate.maxTable) &&
    isNumber(candidate.questionCount)
  );
}

function isUserName(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isQuizAttempt(value: unknown): value is QuizAttempt {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  const question = candidate.question as Record<string, unknown> | undefined;

  return (
    question !== undefined &&
    isNumber(question.left) &&
    isNumber(question.right) &&
    isNumber(candidate.expected) &&
    (candidate.userAnswer === null || isNumber(candidate.userAnswer)) &&
    typeof candidate.correct === "boolean" &&
    (candidate.reason === "correct" ||
      candidate.reason === "wrong" ||
      candidate.reason === "timeout") &&
    isNumber(candidate.timeTakenMs)
  );
}

export async function GET() {
  try {
    const analytics = await getQuizAnalytics();
    return NextResponse.json(analytics);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load analytics." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as unknown;

    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
    }

    const payload = body as Record<string, unknown>;
    if (!isUserName(payload.userName) || !isQuizConfig(payload.config) || !Array.isArray(payload.attempts)) {
      return NextResponse.json({ error: "Invalid quiz result payload." }, { status: 400 });
    }

    const attempts = payload.attempts.filter(isQuizAttempt);
    if (attempts.length !== payload.attempts.length) {
      return NextResponse.json({ error: "Quiz attempts contain invalid data." }, { status: 400 });
    }

    const insertedId = await saveQuizResult({
      userName: payload.userName.trim(),
      config: payload.config,
      attempts,
    });

    return NextResponse.json({ ok: true, insertedId }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save result." },
      { status: 500 }
    );
  }
}
