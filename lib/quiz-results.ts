import { getDatabaseName, getMongoClient } from "./mongodb";

export type QuizConfig = {
  minTable: number;
  maxTable: number;
  questionCount: number;
};

export type QuizTestOptions = QuizConfig;

export type QuizAttempt = {
  question: {
    left: number;
    right: number;
  };
  expected: number;
  userAnswer: number | null;
  correct: boolean;
  reason: "correct" | "wrong" | "timeout";
  timeTakenMs: number;
};

export type QuizScore = {
  correct: number;
  wrong: number;
  timeout: number;
  total: number;
  accuracy: number;
};

export type QuizResultInput = {
  createdAt: Date;
  userName: string;
  config: QuizConfig;
  testOptions: QuizTestOptions;
  attempts: QuizAttempt[];
  score: QuizScore;
};

export type QuizResultRecord = {
  id: string;
  createdAt: string;
  userName: string;
  config: QuizConfig;
  testOptions: QuizTestOptions;
  attempts: QuizAttempt[];
  score: QuizScore;
};

export type UserAnalytics = {
  name: string;
  totalResults: number;
  averageCorrect: number;
  averageAccuracy: number;
  latestAccuracy: number;
  latestTestOptions: QuizTestOptions;
};

export type MissedFactAnalytics = {
  left: number;
  right: number;
  misses: number;
  wrongs: number;
  timeouts: number;
};

export type QuizAnalytics = {
  totalResults: number;
  totalQuestions: number;
  totalCorrect: number;
  totalWrong: number;
  totalTimeouts: number;
  averageCorrect: number;
  averageAccuracy: number;
  recentResults: QuizResultRecord[];
  userSummaries: UserAnalytics[];
  topMissedFacts: MissedFactAnalytics[];
};

const COLLECTION_NAME = "results";

type LegacyQuizResultDocument = {
  _id: { toHexString(): string };
  createdAt?: unknown;
  userName?: unknown;
  config?: unknown;
  testOptions?: unknown;
  attempts?: unknown;
  score?: unknown;
};

function normalizeDate(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "string" || typeof value === "number") {
    const parsedDate = new Date(value);
    if (!Number.isNaN(parsedDate.getTime())) {
      return parsedDate.toISOString();
    }
  }

  return new Date(0).toISOString();
}

function getScore(attempts: QuizAttempt[]): QuizScore {
  const correct = attempts.filter((attempt) => attempt.correct).length;
  const wrong = attempts.filter((attempt) => !attempt.correct && attempt.reason === "wrong").length;
  const timeout = attempts.filter((attempt) => !attempt.correct && attempt.reason === "timeout").length;
  const total = attempts.length;
  const accuracy = total === 0 ? 0 : Math.round((correct / total) * 1000) / 10;

  return {
    correct,
    wrong,
    timeout,
    total,
    accuracy,
  };
}

function normalizeAttempts(value: unknown): QuizAttempt[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((attempt): attempt is QuizAttempt => {
    if (!attempt || typeof attempt !== "object") {
      return false;
    }

    const candidate = attempt as Record<string, unknown>;
    const question = candidate.question as Record<string, unknown> | undefined;

    return (
      question !== undefined &&
      typeof question.left === "number" &&
      typeof question.right === "number" &&
      typeof candidate.expected === "number" &&
      (candidate.userAnswer === null || typeof candidate.userAnswer === "number") &&
      typeof candidate.correct === "boolean" &&
      (candidate.reason === "correct" || candidate.reason === "wrong" || candidate.reason === "timeout") &&
      typeof candidate.timeTakenMs === "number"
    );
  });
}

function normalizeConfig(value: unknown): QuizConfig {
  if (!value || typeof value !== "object") {
    return { minTable: 1, maxTable: 1, questionCount: 0 };
  }

  const candidate = value as Record<string, unknown>;

  return {
    minTable: typeof candidate.minTable === "number" ? candidate.minTable : 1,
    maxTable: typeof candidate.maxTable === "number" ? candidate.maxTable : 1,
    questionCount: typeof candidate.questionCount === "number" ? candidate.questionCount : 0,
  };
}

function normalizeUserName(value: unknown): string {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : "Anonymous";
}

function normalizeScore(value: unknown, attempts: QuizAttempt[]): QuizScore {
  if (value && typeof value === "object") {
    const candidate = value as Record<string, unknown>;
    if (
      typeof candidate.correct === "number" &&
      typeof candidate.wrong === "number" &&
      typeof candidate.timeout === "number" &&
      typeof candidate.total === "number" &&
      typeof candidate.accuracy === "number"
    ) {
      return {
        correct: candidate.correct,
        wrong: candidate.wrong,
        timeout: candidate.timeout,
        total: candidate.total,
        accuracy: candidate.accuracy,
      };
    }
  }

  return getScore(attempts);
}

async function getCollection() {
  const client = await getMongoClient();
  return client.db(getDatabaseName()).collection<QuizResultInput>(COLLECTION_NAME);
}

function serializeResult(document: LegacyQuizResultDocument): QuizResultRecord {
  const attempts = normalizeAttempts(document.attempts);
  const score = normalizeScore(document.score, attempts);
  const testOptions = normalizeConfig(document.testOptions ?? document.config);

  return {
    id: document._id.toHexString(),
    createdAt: normalizeDate(document.createdAt),
    userName: normalizeUserName(document.userName),
    config: normalizeConfig(document.config),
    testOptions,
    attempts,
    score,
  };
}

export async function saveQuizResult(input: {
  userName: string;
  config: QuizConfig;
  attempts: QuizAttempt[];
}): Promise<string> {
  const collection = await getCollection();
  const score = getScore(input.attempts);

  const result = await collection.insertOne({
    createdAt: new Date(),
    userName: input.userName,
    config: input.config,
    testOptions: input.config,
    attempts: input.attempts,
    score,
  });

  return result.insertedId.toHexString();
}

export async function getQuizAnalytics(limit = 12): Promise<QuizAnalytics> {
  const collection = await getCollection();
  const documents = (await collection.find({}).sort({ createdAt: -1 }).toArray()) as LegacyQuizResultDocument[];
  const recentResults = documents.slice(0, limit).map(serializeResult);
  const userMap = new Map<
    string,
    {
      name: string;
      totalResults: number;
      totalCorrect: number;
      totalQuestions: number;
      latestAccuracy: number;
      latestTestOptions: QuizTestOptions;
      latestCreatedAt: string;
    }
  >();

  let totalCorrect = 0;
  let totalWrong = 0;
  let totalTimeouts = 0;
  let totalQuestions = 0;
  const factMap = new Map<string, MissedFactAnalytics>();

  for (const document of documents) {
    const result = serializeResult(document);
    const attempts = normalizeAttempts(document.attempts);
    const score = result.score;

    totalCorrect += score.correct;
    totalWrong += score.wrong;
    totalTimeouts += score.timeout;
    totalQuestions += score.total;

    const userKey = result.userName.toLowerCase();
    const existingUser = userMap.get(userKey);
    if (existingUser) {
      existingUser.totalResults += 1;
      existingUser.totalCorrect += score.correct;
      existingUser.totalQuestions += score.total;
    } else {
      userMap.set(userKey, {
        name: result.userName,
        totalResults: 1,
        totalCorrect: score.correct,
        totalQuestions: score.total,
        latestAccuracy: score.accuracy,
        latestTestOptions: result.testOptions,
        latestCreatedAt: result.createdAt,
      });
    }

    for (const attempt of attempts) {
      if (attempt.correct) {
        continue;
      }

      const key = `${attempt.question.left}-${attempt.question.right}`;
      const existing = factMap.get(key) ?? {
        left: attempt.question.left,
        right: attempt.question.right,
        misses: 0,
        wrongs: 0,
        timeouts: 0,
      };

      existing.misses += 1;
      if (attempt.reason === "timeout") {
        existing.timeouts += 1;
      } else {
        existing.wrongs += 1;
      }

      factMap.set(key, existing);
    }
  }

  const averageCorrect = documents.length === 0 ? 0 : Math.round((totalCorrect / documents.length) * 10) / 10;
  const averageAccuracy = totalQuestions === 0 ? 0 : Math.round((totalCorrect / totalQuestions) * 1000) / 10;
  const userSummaries = Array.from(userMap.values())
    .map((summary) => ({
      name: summary.name,
      totalResults: summary.totalResults,
      averageCorrect:
        summary.totalResults === 0 ? 0 : Math.round((summary.totalCorrect / summary.totalResults) * 10) / 10,
      averageAccuracy:
        summary.totalQuestions === 0 ? 0 : Math.round((summary.totalCorrect / summary.totalQuestions) * 1000) / 10,
      latestAccuracy: summary.latestAccuracy,
      latestTestOptions: summary.latestTestOptions,
      latestCreatedAt: summary.latestCreatedAt,
    }))
    .sort((left, right) => right.latestCreatedAt.localeCompare(left.latestCreatedAt) || left.name.localeCompare(right.name))
    .map(({ name, totalResults, averageCorrect, averageAccuracy, latestAccuracy, latestTestOptions }) => ({
      name,
      totalResults,
      averageCorrect,
      averageAccuracy,
      latestAccuracy,
      latestTestOptions,
    }));
  const topMissedFacts = Array.from(factMap.values())
    .sort((left, right) => right.misses - left.misses || right.timeouts - left.timeouts || right.wrongs - left.wrongs)
    .slice(0, 10);

  return {
    totalResults: documents.length,
    totalQuestions,
    totalCorrect,
    totalWrong,
    totalTimeouts,
    averageCorrect,
    averageAccuracy,
    recentResults,
    userSummaries,
    topMissedFacts,
  };
}

export function buildQuizScore(attempts: QuizAttempt[]): QuizScore {
  return getScore(attempts);
}
