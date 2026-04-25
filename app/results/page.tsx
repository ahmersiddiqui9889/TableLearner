import Link from "next/link";
import { getQuizAnalytics, type QuizAnalytics } from "@/lib/quiz-results";

export const dynamic = "force-dynamic";

function formatDate(isoString: string): string {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(isoString));
}

function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

function formatTestOptions(config: { minTable: number; maxTable: number; questionCount: number }): string {
  return `${config.minTable} to ${config.maxTable} • ${config.questionCount} questions`;
}

export default async function ResultsPage() {
  let analytics: QuizAnalytics;

  try {
    analytics = await getQuizAnalytics();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load analytics.";

    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-50 to-amber-50 px-4 py-8">
        <main className="mx-auto w-full max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 shadow-lg sm:p-10">
          <p className="text-sm font-semibold uppercase tracking-[0.25em] text-slate-500">
            Persistent analytics
          </p>
          <h1 className="mt-2 text-3xl font-bold text-slate-900">Previous Results</h1>
          <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900">
            {message}
          </div>
          <p className="mt-4 text-sm text-slate-600">
            Add a valid MONGODB_URI to .env.local before trying again.
          </p>
          <Link
            href="/"
            className="mt-8 inline-flex items-center justify-center rounded-xl bg-slate-900 px-5 py-3 font-semibold text-white transition hover:bg-slate-700"
          >
            Back to quiz
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-amber-50 px-4 py-8">
      <main className="mx-auto w-full max-w-6xl rounded-3xl border border-slate-200 bg-white p-6 shadow-lg sm:p-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.25em] text-slate-500">
              Persistent analytics
            </p>
            <h1 className="mt-2 text-3xl font-bold text-slate-900">Previous Results</h1>
            <p className="mt-2 max-w-2xl text-slate-600">
              Historical quiz sessions stored in MongoDB, with performance trends and weak-fact analysis.
            </p>
          </div>

          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-5 py-3 font-semibold text-white transition hover:bg-slate-700"
          >
            Back to quiz
          </Link>
        </div>

        {analytics.totalResults === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-slate-600">
            No stored results yet. Finish a quiz to populate this page.
          </div>
        ) : (
          <>
            <section className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
              <article className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-medium text-slate-500">Sessions</p>
                <p className="mt-2 text-3xl font-bold text-slate-900">{analytics.totalResults}</p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-medium text-slate-500">Average correct</p>
                <p className="mt-2 text-3xl font-bold text-slate-900">{analytics.averageCorrect.toFixed(1)}</p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-medium text-slate-500">Latest player</p>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {analytics.recentResults[0]?.userName ?? "Anonymous"}
                </p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-medium text-slate-500">Latest test accuracy</p>
                <p className="mt-2 text-3xl font-bold text-slate-900">
                  {formatPercent(analytics.recentResults[0]?.score.accuracy ?? 0)}
                </p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-medium text-slate-500">Wrong answers</p>
                <p className="mt-2 text-3xl font-bold text-slate-900">{analytics.totalWrong}</p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-medium text-slate-500">Timeouts</p>
                <p className="mt-2 text-3xl font-bold text-slate-900">{analytics.totalTimeouts}</p>
              </article>
            </section>

            <section className="mt-10 grid gap-8 xl:grid-cols-[1.5fr_1fr]">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-xl font-semibold text-slate-900">Recent sessions</h2>
                <div className="mt-4 max-h-[28rem] max-w-full overflow-auto">
                  <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Name</th>
                        <th className="px-3 py-2">Test options</th>
                        <th className="px-3 py-2">Score</th>
                        <th className="px-3 py-2">Accuracy</th>
                        <th className="px-3 py-2">Wrong</th>
                        <th className="px-3 py-2">Timeout</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.recentResults.map((result) => (
                        <tr key={result.id} className="border-b border-slate-100 last:border-b-0">
                          <td className="px-3 py-3 text-slate-700">{formatDate(result.createdAt)}</td>
                          <td className="px-3 py-3 text-slate-700">{result.userName}</td>
                          <td className="px-3 py-3 text-slate-700">{formatTestOptions(result.testOptions)}</td>
                          <td className="px-3 py-3 font-semibold text-slate-900">
                            {result.score.correct}/{result.score.total}
                          </td>
                          <td className="px-3 py-3 text-slate-700">{formatPercent(result.score.accuracy)}</td>
                          <td className="px-3 py-3 text-slate-700">{result.score.wrong}</td>
                          <td className="px-3 py-3 text-slate-700">{result.score.timeout}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <aside className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <h2 className="text-xl font-semibold text-slate-900">User summary</h2>
                <div className="mt-4 max-h-[28rem] max-w-full overflow-auto rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="px-3 py-2">Name</th>
                        <th className="px-3 py-2">Tests</th>
                        <th className="px-3 py-2">Avg correct</th>
                        <th className="px-3 py-2">Avg accuracy</th>
                        <th className="px-3 py-2">Latest accuracy</th>
                        <th className="px-3 py-2">Latest options</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.userSummaries.length === 0 ? (
                        <tr>
                          <td className="px-3 py-4 text-slate-600" colSpan={6}>
                            No user summaries available yet.
                          </td>
                        </tr>
                      ) : (
                        analytics.userSummaries.map((user) => (
                          <tr key={user.name} className="border-b border-slate-100 last:border-b-0">
                            <td className="px-3 py-3 font-medium text-slate-900">{user.name}</td>
                            <td className="px-3 py-3 text-slate-700">{user.totalResults}</td>
                            <td className="px-3 py-3 text-slate-700">{user.averageCorrect.toFixed(1)}</td>
                            <td className="px-3 py-3 text-slate-700">{formatPercent(user.averageAccuracy)}</td>
                            <td className="px-3 py-3 text-slate-700">{formatPercent(user.latestAccuracy)}</td>
                            <td className="px-3 py-3 text-slate-700">{formatTestOptions(user.latestTestOptions)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <h2 className="mt-8 text-xl font-semibold text-slate-900">Most missed facts</h2>
                <div className="mt-4 space-y-3">
                  {analytics.topMissedFacts.length === 0 ? (
                    <p className="text-sm text-slate-600">No weak facts recorded yet.</p>
                  ) : (
                    analytics.topMissedFacts.map((fact) => (
                      <div key={`${fact.left}-${fact.right}`} className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="flex items-center justify-between gap-3">
                          <p className="font-semibold text-slate-900">
                            {fact.left} x {fact.right}
                          </p>
                          <p className="text-sm font-medium text-slate-500">{fact.misses} misses</p>
                        </div>
                        <p className="mt-1 text-sm text-slate-600">
                          {fact.wrongs} wrong, {fact.timeouts} timeout
                          {fact.timeouts === 1 ? "" : "s"}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </aside>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
