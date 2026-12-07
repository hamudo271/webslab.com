import Link from 'next/link';
import { Eye, FileText, CheckCircle2, PenLine, ExternalLink, Radio, RefreshCw, Users } from 'lucide-react';
import { prisma } from '@/lib/db';
import { analytics } from '@/config/analytics';
import { getGa4Stats, getRealtimeUsers, ga4Configured } from '@/lib/ga4';
import { cn } from '@/lib/cn';
import { AdminShell } from '@/components/admin/AdminShell';

export const dynamic = 'force-dynamic';

function formatDate(d: Date | null) {
  if (!d) return '—';
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

/** GA 일자 문자열(YYYYMMDD) → 'M.D' */
function formatGaDate(d: string) {
  return `${Number(d.slice(4, 6))}.${Number(d.slice(6, 8))}`;
}

/** 외부 분석 도구 — env 연결 상태와 대시보드 바로가기 */
const TRACKERS: { name: string; enabled: boolean; note: string; href: string }[] = [
  {
    name: 'Google Analytics 4',
    enabled: analytics.ga4.enabled,
    note: '방문·유입·전환의 기준 데이터',
    href: 'https://analytics.google.com',
  },
  {
    name: '네이버 애널리틱스',
    enabled: analytics.naver.enabled,
    note: '네이버 검색 유입 분석',
    href: 'https://analytics.naver.com',
  },
  {
    name: 'Microsoft Clarity',
    enabled: analytics.clarity.enabled,
    note: '히트맵 · 세션 녹화(무료)',
    href: 'https://clarity.microsoft.com',
  },
  {
    name: 'Meta 픽셀',
    enabled: analytics.metaPixel.enabled,
    note: '메타 광고 전환 · 리타겟팅',
    href: 'https://business.facebook.com/events_manager2',
  },
  {
    name: '카카오 픽셀',
    enabled: analytics.kakaoPixel.enabled,
    note: '카카오모먼트 광고 전환',
    href: 'https://business.kakao.com',
  },
];

export default async function AdminStatsPage({
  searchParams,
}: {
  searchParams?: Promise<{ refresh?: string }>;
}) {
  // GA4 방문 현황 (서버 캐시 1시간 — 무료 할당량의 1% 미만 사용).
  // ?refresh=1 이면 캐시를 건너뛰고 즉시 재조회 (관리자 수동 새로고침).
  const force = (await searchParams)?.refresh === '1';
  const [ga4Stats, realtimeUsers] = ga4Configured()
    ? await Promise.all([getGa4Stats({ force }), getRealtimeUsers({ force })])
    : [null, null];

  let error: string | null = null;
  let totals = { all: 0, published: 0, draft: 0, views: 0 };
  let topPosts: {
    id: number;
    title: string;
    slug: string;
    category: string;
    status: string;
    publishedAt: Date | null;
    viewCount: number;
  }[] = [];
  let byCategory: { category: string; count: number; views: number }[] = [];

  try {
    const [all, published, viewAgg, top, groups] = await Promise.all([
      prisma.post.count(),
      prisma.post.count({ where: { status: 'PUBLISHED' } }),
      prisma.post.aggregate({ _sum: { viewCount: true } }),
      prisma.post.findMany({
        orderBy: { viewCount: 'desc' },
        take: 10,
        select: {
          id: true,
          title: true,
          slug: true,
          category: true,
          status: true,
          publishedAt: true,
          viewCount: true,
        },
      }),
      prisma.post.groupBy({
        by: ['category'],
        _count: { _all: true },
        _sum: { viewCount: true },
        orderBy: { _sum: { viewCount: 'desc' } },
      }),
    ]);
    totals = {
      all,
      published,
      draft: all - published,
      views: viewAgg._sum.viewCount ?? 0,
    };
    topPosts = top;
    byCategory = groups.map((g) => ({
      category: g.category,
      count: g._count._all,
      views: g._sum.viewCount ?? 0,
    }));
  } catch (err) {
    console.error('[admin:stats]', err);
    error = '통계를 불러오지 못했습니다. 데이터베이스 연결을 확인해 주세요.';
  }

  const summary = [
    { label: '전체 글', value: totals.all, icon: FileText },
    { label: '발행됨', value: totals.published, icon: CheckCircle2 },
    { label: '임시저장', value: totals.draft, icon: PenLine },
    { label: '누적 조회수', value: totals.views, icon: Eye },
  ];

  return (
    <AdminShell>
      <div className="flex items-baseline justify-between">
        <h1 className="text-xl font-extrabold tracking-tightest">통계</h1>
        <p className="text-xs text-text-muted">
          조회수는 CMS로 발행한 글 기준(정적 12편은 집계 대상 아님)
        </p>
      </div>

      {/* ===== 방문 현황 (GA4) ===== */}
      <h2 className="mt-6 flex items-center gap-2 text-sm font-bold text-text-primary">
        <Users size={15} className="text-primary" />
        방문 현황
        <span className="font-normal text-text-muted">· Google Analytics</span>
        <Link
          href="/admin/stats?refresh=1"
          prefetch={false}
          className="ml-auto inline-flex items-center gap-1 rounded-md border border-border bg-white px-2.5 py-1 text-xs font-medium text-text-secondary transition-colors hover:border-primary hover:text-primary"
        >
          <RefreshCw size={12} />
          새로고침
        </Link>
      </h2>
      {!ga4Configured() ? (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          GA4 연동 대기 중 — Railway에 <code className="font-mono">GA4_SERVICE_ACCOUNT_KEY_B64</code>{' '}
          환경변수를 설정하면 방문자·유입·전환 통계가 여기에 표시됩니다.
        </div>
      ) : ga4Stats && 'error' in ga4Stats ? (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <p className="font-semibold">GA4 데이터를 불러오지 못했습니다.</p>
          <p className="mt-1">{ga4Stats.error}</p>
          <p className="mt-2 text-xs text-amber-700">
            Google Cloud에서 Analytics Data API·Admin API 활성화 여부와, GA 속성에 서비스 계정
            뷰어 권한이 부여됐는지 확인하세요.
          </p>
        </div>
      ) : ga4Stats ? (
        <>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-lg border border-black/10 bg-white p-4">
              <div className="flex items-center gap-2 text-text-muted">
                <Radio size={14} className="text-green-600" />
                <span className="text-xs font-medium">실시간 접속</span>
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums tracking-tightest">
                {realtimeUsers ?? '—'}
                <span className="ml-1 text-sm font-semibold text-text-muted">명</span>
              </p>
            </div>
            {ga4Stats.summary.map((s) => (
              <div key={s.label} className="rounded-lg border border-black/10 bg-white p-4">
                <p className="text-xs font-medium text-text-muted">{s.label}</p>
                <p className="mt-2 text-2xl font-extrabold tabular-nums tracking-tightest">
                  {s.users.toLocaleString()}
                  <span className="ml-1 text-sm font-semibold text-text-muted">명</span>
                </p>
                <p className="mt-0.5 text-xs text-text-muted">
                  페이지뷰 {s.pageViews.toLocaleString()}
                </p>
              </div>
            ))}
          </div>

          {/* 일별 방문 추이 */}
          <div className="mt-3 rounded-lg border border-black/10 bg-white p-4">
            <div className="flex items-baseline justify-between">
              <p className="text-xs font-bold text-text-primary">일별 방문 (14일)</p>
              <p className="text-[11px] text-text-muted">
                {formatGaDate(ga4Stats.daily[0].date)} ~ {formatGaDate(ga4Stats.daily[13].date)}
              </p>
            </div>
            <div className="mt-3 flex h-20 items-end gap-1">
              {ga4Stats.daily.map((d) => {
                const max = Math.max(...ga4Stats.daily.map((x) => x.users), 1);
                return d.users === 0 ? (
                  <div
                    key={d.date}
                    title={`${formatGaDate(d.date)} · 0명`}
                    className="h-[3px] flex-1 rounded-sm bg-black/10"
                  />
                ) : (
                  <div
                    key={d.date}
                    title={`${formatGaDate(d.date)} · ${d.users.toLocaleString()}명`}
                    className="flex-1 rounded-t-sm bg-primary/60 transition-colors hover:bg-primary"
                    style={{ height: `${Math.max((d.users / max) * 100, 6)}%` }}
                  />
                );
              })}
            </div>
          </div>

          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            {/* 인기 페이지 */}
            <div className="rounded-lg border border-black/10 bg-white p-4">
              <p className="text-xs font-bold text-text-primary">인기 페이지 TOP 10 (30일)</p>
              {ga4Stats.topPages.length === 0 ? (
                <p className="mt-3 text-sm text-text-muted">아직 집계된 데이터가 없습니다.</p>
              ) : (
                <ul className="mt-2 divide-y divide-black/5">
                  {ga4Stats.topPages.map((pg) => {
                    const max = Math.max(...ga4Stats.topPages.map((p) => p.views), 1);
                    return (
                      <li key={pg.path} className="relative flex items-center justify-between gap-3 py-1.5">
                        <span
                          aria-hidden
                          className="absolute inset-y-1 left-0 rounded-sm bg-primary/[0.08]"
                          style={{ width: `${(pg.views / max) * 100}%` }}
                        />
                        <span className="relative truncate text-sm" title={pg.title}>
                          {pg.path}
                        </span>
                        <span className="relative shrink-0 text-sm font-semibold tabular-nums">
                          {pg.views.toLocaleString()}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            {/* 유입 채널 + 전환 */}
            <div className="space-y-3">
              <div className="rounded-lg border border-black/10 bg-white p-4">
                <p className="text-xs font-bold text-text-primary">유입 채널 (30일 세션)</p>
                {ga4Stats.channels.length === 0 ? (
                  <p className="mt-3 text-sm text-text-muted">아직 집계된 데이터가 없습니다.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-black/5">
                    {ga4Stats.channels.map((c) => {
                      const max = Math.max(...ga4Stats.channels.map((ch) => ch.sessions), 1);
                      return (
                        <li key={c.channel} className="relative flex items-center justify-between py-1.5">
                          <span
                            aria-hidden
                            className="absolute inset-y-1 left-0 rounded-sm bg-primary/[0.08]"
                            style={{ width: `${(c.sessions / max) * 100}%` }}
                          />
                          <span className="relative text-sm">{c.channel}</span>
                          <span className="relative text-sm font-semibold tabular-nums">
                            {c.sessions.toLocaleString()}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <div className="rounded-lg border border-primary/25 bg-primary/5 p-4">
                <p className="text-xs font-bold text-primary">견적 문의 전환 (30일)</p>
                <p className="mt-1.5 text-2xl font-extrabold tabular-nums tracking-tightest">
                  {ga4Stats.leads30d.toLocaleString()}
                  <span className="ml-1 text-sm font-semibold text-text-secondary">건</span>
                </p>
              </div>
            </div>
          </div>
          {/* 네이버 유입 — 네이버 애널리틱스는 공개 API가 없어 GA4 소스로 집계 */}
          <div className="mt-4 rounded-lg border border-[#03c75a]/30 bg-white p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="flex items-center gap-2 text-xs font-bold text-text-primary">
                <span aria-hidden className="h-2 w-2 rounded-full bg-[#03c75a]" />
                네이버 유입 (30일 세션)
              </p>
              <a
                href="https://analytics.naver.com/inflow/keywords.html"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-text-muted hover:text-primary"
              >
                검색어는 네이버 애널리틱스에서 보기
                <ExternalLink size={11} />
              </a>
            </div>
            <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
              <div>
                <p className="text-2xl font-extrabold tabular-nums tracking-tightest">
                  {ga4Stats.naver.total.toLocaleString()}
                  <span className="ml-1 text-sm font-semibold text-text-muted">회</span>
                </p>
                <ul className="mt-3 grid grid-cols-2 gap-2">
                  {ga4Stats.naver.groups.map((g) => (
                    <li key={g.group} className="rounded-md bg-[#03c75a]/[0.07] px-3 py-2">
                      <p className="text-[11px] font-medium text-text-muted">{g.label}</p>
                      <p className="mt-0.5 text-sm font-bold tabular-nums">{g.sessions.toLocaleString()}</p>
                    </li>
                  ))}
                  <li className="rounded-md bg-black/[0.04] px-3 py-2">
                    <p className="text-[11px] font-medium text-text-muted">비교 · 구글 검색</p>
                    <p className="mt-0.5 text-sm font-bold tabular-nums">
                      {ga4Stats.naver.googleOrganic.toLocaleString()}
                    </p>
                  </li>
                </ul>
              </div>
              <div>
                <p className="text-[11px] font-medium text-text-muted">네이버로 들어와 처음 본 페이지</p>
                {ga4Stats.naver.landingPages.length === 0 ? (
                  <p className="mt-3 text-sm text-text-muted">아직 집계된 데이터가 없습니다.</p>
                ) : (
                  <ul className="mt-1 divide-y divide-black/5">
                    {ga4Stats.naver.landingPages.map((lp) => {
                      const max = Math.max(...ga4Stats.naver.landingPages.map((x) => x.sessions), 1);
                      return (
                        <li key={lp.path} className="relative flex items-center justify-between gap-3 py-1.5">
                          <span
                            aria-hidden
                            className="absolute inset-y-1 left-0 rounded-sm bg-[#03c75a]/[0.1]"
                            style={{ width: `${(lp.sessions / max) * 100}%` }}
                          />
                          <span className="relative truncate text-sm">{lp.path}</span>
                          <span className="relative shrink-0 text-sm font-semibold tabular-nums">
                            {lp.sessions.toLocaleString()}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-text-muted">
              Google Analytics에 잡힌 네이버 출처(검색·블로그·검색광고)를 묶은 수치입니다. 네이버 검색은
              검색어를 넘겨주지 않아 어떤 검색어로 들어왔는지는 네이버 애널리틱스 &lsquo;유입검색어&rsquo;에서
              확인합니다.
            </p>
          </div>

          <p className="mt-2 text-right text-[11px] text-text-muted">
            1시간 캐시 · 마지막 갱신{' '}
            {new Date(ga4Stats.fetchedAt).toLocaleTimeString('ko-KR', {
              timeZone: 'Asia/Seoul',
              hour: '2-digit',
              minute: '2-digit',
            })}
            {' · '}방문 수치는 GA 집계 특성상 몇 시간 늦게 반영됩니다
          </p>
        </>
      ) : null}

      {/* ===== 칼럼 글 통계 ===== */}
      <h2 className="mt-10 text-sm font-bold text-text-primary">칼럼 글 통계</h2>

      {error ? (
        <div className="mt-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      ) : (
        <>
          {/* 요약 카드 */}
          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            {summary.map((s) => (
              <div key={s.label} className="rounded-lg border border-black/10 bg-white p-4">
                <div className="flex items-center gap-2 text-text-muted">
                  <s.icon size={14} />
                  <span className="text-xs font-medium">{s.label}</span>
                </div>
                <p className="mt-2 text-2xl font-extrabold tabular-nums tracking-tightest">
                  {s.value.toLocaleString()}
                </p>
              </div>
            ))}
          </div>

          {/* 조회수 TOP 10 */}
          <h2 className="mt-10 text-sm font-bold text-text-primary">조회수 TOP 10</h2>
          {topPosts.length === 0 ? (
            <p className="mt-3 rounded-md border border-black/10 bg-white p-6 text-sm text-text-muted">
              아직 집계할 글이 없습니다. 새 글을 발행하면 조회수가 쌓입니다.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-lg border border-black/10 bg-white">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-black/10 text-left text-xs text-text-muted">
                    <th className="px-4 py-2.5 font-medium">제목</th>
                    <th className="px-4 py-2.5 font-medium">카테고리</th>
                    <th className="px-4 py-2.5 font-medium">상태</th>
                    <th className="px-4 py-2.5 font-medium">발행일</th>
                    <th className="px-4 py-2.5 text-right font-medium">조회수</th>
                  </tr>
                </thead>
                <tbody>
                  {topPosts.map((p) => (
                    <tr key={p.id} className="border-b border-black/5 last:border-0">
                      <td className="max-w-[320px] truncate px-4 py-2.5">
                        <Link
                          href={`/admin/posts/${p.id}/edit`}
                          className="font-medium hover:text-primary"
                        >
                          {p.title}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 text-text-secondary">{p.category}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={cn(
                            'rounded px-1.5 py-0.5 text-xs font-semibold',
                            p.status === 'PUBLISHED'
                              ? 'bg-primary/10 text-primary'
                              : 'bg-black/5 text-text-muted',
                          )}
                        >
                          {p.status === 'PUBLISHED' ? '발행' : '임시'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-text-secondary">
                        {formatDate(p.publishedAt)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                        {p.viewCount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 카테고리별 */}
          {byCategory.length > 0 && (
            <>
              <h2 className="mt-10 text-sm font-bold text-text-primary">카테고리별</h2>
              <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                {byCategory.map((c) => (
                  <div key={c.category} className="rounded-lg border border-black/10 bg-white p-4">
                    <p className="text-xs font-medium text-text-muted">{c.category}</p>
                    <p className="mt-1 text-sm">
                      <span className="font-bold">{c.count}</span>
                      <span className="text-text-muted">편 · </span>
                      <span className="font-bold">{c.views.toLocaleString()}</span>
                      <span className="text-text-muted"> 조회</span>
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {/* 외부 분석 도구 상태 */}
      <h2 className="mt-10 text-sm font-bold text-text-primary">외부 분석 도구</h2>
      <p className="mt-1 text-xs text-text-muted">
        방문자·유입·전환 통계는 아래 도구에서 확인합니다. Railway 환경변수에 ID를 넣으면
        자동으로 연결됩니다.
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {TRACKERS.map((t) => (
          <a
            key={t.name}
            href={t.href}
            target="_blank"
            rel="noreferrer"
            className="group flex items-start justify-between gap-3 rounded-lg border border-black/10 bg-white p-4 transition-colors hover:border-primary/40"
          >
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold">
                {t.name}
                <ExternalLink size={12} className="text-text-muted group-hover:text-primary" />
              </p>
              <p className="mt-1 text-xs text-text-muted">{t.note}</p>
            </div>
            <span
              className={cn(
                'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold',
                t.enabled ? 'bg-green-100 text-green-700' : 'bg-black/5 text-text-muted',
              )}
            >
              {t.enabled ? '연결됨' : '미연결'}
            </span>
          </a>
        ))}
      </div>
    </AdminShell>
  );
}
