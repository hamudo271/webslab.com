import { describe, expect, it } from 'vitest';
import { checkAttachments, inquiryFromFormData, inquirySchema } from './inquiry';
import { renderInquiryMail } from '@/lib/inquiry-mail';

function form(entries: [string, string][]) {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return fd;
}

describe('문의 스키마', () => {
  it('견적 문의 — 필수만 채워도 통과하고 선택 칸은 빈 값이 된다', () => {
    const parsed = inquirySchema.safeParse(
      inquiryFromFormData(
        form([
          ['kind', 'project'],
          ['projectType', '리뉴얼'],
          ['company', '웹스랩'],
          ['name', '홍길동 팀장'],
          ['phone', '010-1234-5678'],
          ['email', 'hong@example.com'],
          ['budget', '300~500만원'],
          ['message', '리뉴얼 견적 부탁드립니다'],
          ['refUrls', 'https://a.com'],
          ['refUrls', ' '],
          ['privacyConsent', 'true'],
        ]),
      ),
    );
    expect(parsed.success).toBe(true);
    if (parsed.success && parsed.data.kind === 'project') {
      expect(parsed.data.refUrls).toEqual(['https://a.com']);
      expect(parsed.data.budget).toBe('300~500만원');
      expect(parsed.data.deadline).toBe('');
    }
  });

  it('동의하지 않으면 거부한다', () => {
    const parsed = inquirySchema.safeParse(
      inquiryFromFormData(form([['kind', 'quick'], ['name', '김'], ['phone', '010-1111-2222']])),
    );
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues[0].message).toContain('동의');
  });

  it('간편 상담 — 이름·연락처·동의', () => {
    const ok = inquirySchema.safeParse(
      inquiryFromFormData(
        form([
          ['kind', 'quick'],
          ['name', '김철수'],
          ['phone', '01012345678'],
          ['inquiryType', '유지보수'],
          ['privacyConsent', 'true'],
        ]),
      ),
    );
    expect(ok.success).toBe(true);
  });

  it('유지보수 — 작업은 여러 개, 메일 연락처면 회신 주소로 쓴다', () => {
    const parsed = inquirySchema.safeParse(
      inquiryFromFormData(
        form([
          ['kind', 'maintenance'],
          ['url', 'www.example.co.kr'],
          ['mode', '월 단위 구독'],
          ['work', '월간 백업'],
          ['work', '콘텐츠 수정'],
          ['name', '예시상사'],
          ['reach', 'admin@example.co.kr'],
          ['privacyConsent', 'true'],
        ]),
      ),
    );
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    const mail = renderInquiryMail(parsed.data);
    expect(mail.subject).toContain('유지보수 신청');
    expect(mail.replyTo).toBe('admin@example.co.kr');
    expect(mail.html).toContain('월간 백업, 콘텐츠 수정');
  });

  it('채용 지원 — 분야·이름·연락처·이메일·동의만 필수, 메일 제목에 분야가 들어가고 회신은 지원자에게', () => {
    const parsed = inquirySchema.safeParse(
      inquiryFromFormData(
        form([
          ['kind', 'career'],
          ['position', '웹 디자이너'],
          ['name', '김지원'],
          ['phone', '010-2222-3333'],
          ['email', 'jiwon@example.com'],
          ['privacyConsent', 'true'],
        ]),
      ),
    );
    expect(parsed.success).toBe(true);
    if (!parsed.success || parsed.data.kind !== 'career') return;
    expect(parsed.data.portfolioUrl).toBe('');
    const mail = renderInquiryMail(
      { ...parsed.data, message: '<b>안녕하세요</b>' },
      [{ name: '이력서.pdf', size: 300 * 1024 }],
    );
    expect(mail.subject).toBe('[websLAB 채용 지원] 웹 디자이너 — 김지원');
    expect(mail.replyTo).toBe('jiwon@example.com');
    expect(mail.html).toContain('자기소개');
    expect(mail.html).not.toContain('<b>안녕하세요</b>');
    expect(mail.html).toContain('이력서.pdf');
  });

  it('채용 지원 — 분야를 고르지 않거나 이메일이 틀리면 거부한다', () => {
    const base: [string, string][] = [
      ['kind', 'career'],
      ['name', '김지원'],
      ['phone', '010-2222-3333'],
      ['privacyConsent', 'true'],
    ];
    const noPosition = inquirySchema.safeParse(inquiryFromFormData(form([...base, ['email', 'a@b.co']])));
    expect(noPosition.success).toBe(false);
    const badEmail = inquirySchema.safeParse(
      inquiryFromFormData(form([...base, ['position', '웹 기획·PM'], ['email', 'not-mail']])),
    );
    expect(badEmail.success).toBe(false);
  });

  it('무료 진단 — 주소·회신 연락처·동의만 필수, 회사명은 선택이고 메일 연락처면 회신 주소로 쓴다', () => {
    const parsed = inquirySchema.safeParse(
      inquiryFromFormData(
        form([
          ['kind', 'diagnosis'],
          ['url', 'yourcompany.co.kr'],
          ['reach', 'kim@example.com'],
          ['privacyConsent', 'true'],
        ]),
      ),
    );
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.kind === 'diagnosis' && parsed.data.name).toBe('');
    const mail = renderInquiryMail(parsed.data, [], { page: '/' });
    expect(mail.subject).toContain('무료 진단 신청');
    expect(mail.subject).toContain('yourcompany.co.kr');
    expect(mail.replyTo).toBe('kim@example.com');
    expect(mail.html).toContain('1영업일 안에 개선점 3가지');

    const noUrl = inquirySchema.safeParse(
      inquiryFromFormData(form([['kind', 'diagnosis'], ['reach', '010-1234-5678'], ['privacyConsent', 'true']])),
    );
    expect(noUrl.success).toBe(false);
    const noConsent = inquirySchema.safeParse(
      inquiryFromFormData(form([['kind', 'diagnosis'], ['url', 'a.co.kr'], ['reach', '010-1234-5678']])),
    );
    expect(noConsent.success).toBe(false);
  });

  it('알 수 없는 kind는 거부한다', () => {
    expect(inquirySchema.safeParse({ kind: 'other', privacyConsent: true }).success).toBe(false);
  });
});

describe('알림 메일', () => {
  it('입력값을 이스케이프하고 첨부 목록을 적는다', () => {
    const mail = renderInquiryMail(
      {
        kind: 'project',
        projectType: '신규 제작',
        company: '<회사>',
        name: '홍',
        phone: '010-1234-5678',
        email: 'a@b.co',
        currentSite: '',
        refUrls: [],
        budget: '',
        deadline: '',
        message: '<script>x</script>',
        privacyConsent: true,
      },
      [{ name: '제안요청서.pdf', size: 2 * 1024 * 1024 }],
    );
    expect(mail.html).not.toContain('<script>x</script>');
    expect(mail.html).toContain('&lt;회사&gt;');
    expect(mail.html).toContain('제안요청서.pdf (2.0 MB)');
    expect(mail.replyTo).toBe('a@b.co');
  });
});

describe('첨부파일 제한', () => {
  const MB = 1024 * 1024;
  it('허용 형식·용량이면 통과', () => {
    expect(checkAttachments([{ name: 'rfp.hwp', size: 3 * MB }, { name: 'logo.PNG', size: MB }])).toBeNull();
  });
  it('실행 파일 등은 거부', () => {
    expect(checkAttachments([{ name: 'setup.exe', size: 10 }])).toContain('지원하지 않는');
  });
  it('개수·파일당·합계 용량 제한', () => {
    const f = { name: 'a.pdf', size: MB };
    expect(checkAttachments([f, f, f, f])).toContain('최대 3개');
    expect(checkAttachments([{ name: 'big.pdf', size: 11 * MB }])).toContain('10MB');
    expect(
      checkAttachments([
        { name: 'a.pdf', size: 9 * MB },
        { name: 'b.pdf', size: 9 * MB },
        { name: 'c.pdf', size: 9 * MB },
      ]),
    ).toContain('25MB');
  });
});

describe('문의 스키마 — 방문자가 실제로 적는 값(2026-12-09 점검)', () => {
  const base: [string, string][] = [
    ['kind', 'project'],
    ['company', '웹스랩'],
    ['name', '홍길동 팀장'],
    ['phone', '010-1234-5678'],
    ['email', 'hong@example.com'],
    ['budget', '1000만원 이상'],
    ['message', '리뉴얼 견적 부탁드립니다'],
    ['privacyConsent', 'true'],
  ];
  const parse = (over: [string, string][]) => {
    const keys = new Set(over.map(([k]) => k));
    return inquirySchema.safeParse(inquiryFromFormData(form([...base.filter(([k]) => !keys.has(k)), ...over])));
  };

  it('연락처는 점·설명이 섞여도 숫자가 7자리 이상이면 받는다', () => {
    for (const phone of ['010.1234.5678', '010 1234 5678', '02)123-4567', '010-1234-5678 (오후 통화 가능)', '+82 10 1234 5678']) {
      expect(parse([['phone', phone]]).success, phone).toBe(true);
    }
    expect(parse([['phone', '전화 주세요']]).success).toBe(false);
  });

  it('예산은 필수다(2026-12-15 — 5구간 선택)', () => {
    const r = parse([['budget', '']]);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe('예산 구간을 선택해 주세요');
  });

  it('메일 앞뒤 공백은 잘라 내고 받는다', () => {
    const r = parse([['email', '  hong@example.com ']]);
    expect(r.success).toBe(true);
    if (r.success && r.data.kind === 'project') expect(r.data.email).toBe('hong@example.com');
  });

  it('긴 주소·긴 예산 설명도 받는다(예전 한도 300자·100자에 걸려 거절되던 값)', () => {
    const longUrl = `https://example.com/page?${'utm_source=naver&'.repeat(40)}`;
    expect(longUrl.length).toBeGreaterThan(300);
    expect(parse([['currentSite', longUrl], ['refUrls', longUrl], ['budget', '가'.repeat(250)], ['deadline', '나'.repeat(250)]]).success).toBe(true);
  });

  it('어떤 칸이 한도를 넘어도 오류 문구는 한국어다(zod 기본 영어 문구가 방문자에게 나가지 않게)', () => {
    const huge = '가'.repeat(5000);
    const cases: [string, string][][] = [
      [['company', huge]], [['name', huge]], [['phone', '0'.repeat(100)]], [['currentSite', huge]], [['refUrls', huge]],
      [['budget', huge]], [['deadline', huge]], [['message', huge]], [['projectType', huge]],
      [['kind', 'quick'], ['inquiryType', huge]],
      [['kind', 'maintenance'], ['url', huge], ['reach', '010-1234-5678']],
      [['kind', 'maintenance'], ['url', 'a.com'], ['reach', huge]],
      [['kind', 'maintenance'], ['url', 'a.com'], ['reach', '010-1234-5678'], ['mode', huge]],
      [['kind', 'career'], ['position', '디자이너'], ['portfolioUrl', huge]],
      [['kind', 'diagnosis'], ['url', huge], ['reach', '010-1234-5678']],
      [['kind', 'diagnosis'], ['url', 'a.com'], ['reach', '010-1234-5678'], ['name', huge]],
    ];
    for (const over of cases) {
      const r = parse(over);
      expect(r.success, JSON.stringify(over[0][0])).toBe(false);
      if (!r.success) expect(r.error.issues[0].message, over.map(([k]) => k).join(',')).toMatch(/[가-힣]/);
    }
    const six = parse([1, 2, 3, 4, 5, 6].map((n) => ['refUrls', `https://a${n}.com`] as [string, string]));
    expect(six.success).toBe(false);
    if (!six.success) expect(six.error.issues[0].message).toMatch(/5개/);
  });
});
