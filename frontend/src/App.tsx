import { useEffect, useState, type FormEvent } from 'react'
import './App.css'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'

interface Course {
  course_id: number
  course_name: string
  degree_type: string | null
  field_of_study: string | null
  duration_years: number | null
  total_offerings: number
  institution_count: number
  universities: string | null
  pending_offerings: number
  verified_offerings: number
}

interface CourseResponse {
  total_returned: number
  search: string | null
  courses: Course[]
}
interface CollegeOffering {
  offering_id: number
  qualification_title: string
  specialization: string | null
  campus_name: string | null
  academic_year: number | string | null
  intake: number | null
  management_type: string | null
  approval_body: string | null
  approval_status: string | null
  verification_status: string
  source_url: string | null
  last_verified_at: string | null
  institution_id: number
  institution_name: string
  institution_type: string | null
  district: string | null
  state: string | null
  is_autonomous: boolean
  university_id: number | null
  university_name: string | null
  university_abbreviation: string | null
}

interface CourseRecommendation {
  recommendation_id: number
  assessment_id: number
  course_id: number
  interest_match_score: number
  aptitude_match_score: number
  academic_match_score: number | null
  overall_match_score: number
  rank_position: number
  eligibility_status: string
  recommendation_explanation: string
  is_provisional: boolean
  course_name: string
  degree_type: string | null
  field_of_study: string | null
  education_level_id: number
  duration_years: number | null
  college_offerings: CollegeOffering[]
}

interface RecommendationResponse {
  assessment_id: number
  student_id?: number
  total_recommendations: number
  academic_eligibility: string
  recommendations_are_provisional: boolean
  recommendations: CourseRecommendation[]
  message?: string
}

interface StudentProfile {
  user_id: number
  email: string
  student_id: number
  full_name: string
}

interface LoginResponse {
  access_token: string
  token_type: string
  expires_in: number
}

interface AptitudeQuestion {
  question_id: number
  aptitude_category: string
  question_text: string
  options: {
    A: string
    B: string
    C: string
    D: string
  }
  marks: number
  display_order: number
  selected_option: 'A' | 'B' | 'C' | 'D' | null
}

interface AptitudeAssessment {
  assessment_id: number
  assessment_status: string
  started_at: string
  deadline_at: string
  duration_minutes: number
  remaining_seconds: number
  total_questions: number
  answered_questions: number
  questions: AptitudeQuestion[]
}

interface AptitudeResult {
  assessment_id: number
  total_questions: number
  answered_questions: number
  total_marks: number
  marks_earned: number
  category_scores: Record<string, number>
  overall_aptitude_score: number
}

/* ---------------- INTEREST ANALYSIS TYPES ---------------- */

interface InterestQuestion {
  question_id: number
  interest_category: string
  question_text: string
  display_order: number
  response_value: number | null
}

interface InterestAssessment {
  assessment_id: number
  assessment_status: string
  interest_completed: boolean
  aptitude_completed: boolean
  interest_score: number | null
  aptitude_score: number | null
  total_questions: number
  answered_questions: number
  questions: InterestQuestion[]
}

interface InterestResult {
  assessment_id: number
  total_questions: number
  answered_questions: number
  overall_interest_score: number
  category_scores: Record<string, number>
}

interface LatestAssessmentResponse {
  has_assessment: boolean
  assessment_id?: number
  assessment_status?: string
  interest?: {
    completed: boolean
    assessment: InterestAssessment | null
    result: InterestResult | null
  }
  aptitude?: {
    completed: boolean
    assessment: AptitudeAssessment | null
    result: AptitudeResult | null
  }
}


type DashboardPage =
  | 'home'
  | 'interests'
  | 'aptitude'
  | 'skills'
  | 'simulator'
  | 'recommendations'
  | 'catalogue'
| 'dashboard'

interface LocalisedText {
  en: string
  ml: string
}

interface AnalysisCheck {
  id: string
  met: boolean
  label: LocalisedText
}

interface AnalysisIssue {
  id: string
  text: LocalisedText
}

interface AnalysisResult {
  checks: AnalysisCheck[]
  issues: AnalysisIssue[]
}

/* -------------------------------------------------------
   BUSINESS ANALYST CHALLENGE - RULE-BASED ANSWER ANALYSIS
------------------------------------------------------- */

const rx = (en: string, ml = '') =>
  new RegExp(`\\b(?:${en})\\b` + (ml ? `|(?:${ml})` : ''))

const PRODUCT_MAP: Record<string, string> = {
  a: 'a',
  b: 'b',
  c: 'c',
  'എ': 'a',
  'ബി': 'b',
  'സി': 'c',
}

const AMOUNT_MAP: Record<string, string> = {
  '72': 'b',
  '60': 'a',
  '50': 'c',
}

const NEGATION = /n't|\bnot\b|\bnever\b|à´…à´²àµà´²/
const AMOUNT = /(?:72|60|50),?000/

const REVENUE = rx('revenue|income|earn|earned|earns|earning|turnover', 'à´µà´°àµà´®à´¾à´¨à´‚')
const UNITS = rx('units?|sold|selling|sells|quantity|volume', 'à´¯àµ‚à´£à´¿à´±àµà´±àµ')
const SUPERLATIVE = rx(
  'highest|most|top|best|largest|biggest|higher|greater|more|leading|maximum',
  'à´à´±àµà´±à´µàµà´‚|à´•àµ‚à´Ÿàµà´¤àµ½|à´‰à´¯àµ¼à´¨àµà´¨'
)
const STRONG_RECOMMEND = rx(
  'recommend(?:ation|ed|s)?|suggest(?:ion|ed|s)?|propose(?:d|s)?|focus(?:ed|es|ing)?|invest(?:ment|ed|s)?|prioriti[sz](?:e|ed|es|ing)|promot(?:e|ed|es|ing)|advertis(?:e|ed|es|ing)|spend|choose|go with|select|feature|target',
  'à´¨à´¿àµ¼à´¦àµà´¦àµ‡à´¶|à´¶àµà´°à´¦àµà´§|à´¤à´¿à´°à´žàµà´žàµ†à´Ÿàµà´•àµà´•'
)
const BEST_WORD = rx('best', 'à´®à´¿à´•à´šàµà´š')
const REASON = rx(
  'because|since|therefore|so that|due to|as it|which is why|given that',
  'കാരണം|അതിനാൽ'
)
const FACTOR = rx(
  'profit|profits|margin|margins|cost|costs|demand|competitor|competitors|competition|expenses|pricing|inventory|stock',
  'ലാഭം|à´šàµ†à´²à´µàµ|à´†à´µà´¶àµà´¯à´‚|à´®à´¤àµà´¸à´°'
)
const CONSIDER = rx(
  'compare|check|investigate|analy[sz]e|analysis|consider|review|look at|look into|evaluate|depends|depend|whether|verify|assess|examine|study|understand|if',
  'à´¤à´¾à´°à´¤à´®àµà´¯|പരിശോധി|പരിഗണി|à´µà´¿à´²à´¯à´¿à´°àµà´¤àµà´¤|à´†à´£àµ†à´™àµà´•à´¿àµ½'
)
const DISMISS = rx(
  "no need|not need|don't need|do not need|dont need|ignore|ignoring|irrelevant|doesn't matter|does not matter|skip|without checking|without analysis",
  'à´†à´µà´¶àµà´¯à´®à´¿à´²àµà´²|à´’à´´à´¿à´µà´¾à´•àµà´•'
)
const OVERCONFIDENT = rx(
  'definitely|certainly|obviously|guaranteed|guarantee|for sure|no doubt|surely|nothing else|no need to (?:check|analy[sz]e|investigate|look|consider|verify)|without (?:checking|analysis|analy[sz]ing)',
  'à´‰à´±à´ªàµà´ªà´¾à´¯àµà´‚|à´¤àµ€àµ¼à´šàµà´šà´¯à´¾à´¯àµà´‚'
)
const EXTREME = rx(
  "stop selling|stop (?:producing|making)|discontinue|all (?:of )?(?:the |our |its )?(?:company's )?(?:money|budget|funds|capital|resources)|entire budget|whole budget|everything on|shut down",
  'à´¨à´¿àµ¼à´¤àµà´¤à´£à´‚|à´¨à´¿àµ¼à´¤àµà´¤àµà´•|à´®àµà´´àµà´µàµ» à´ªà´£à´µàµà´‚|à´®àµà´´àµà´µàµ» à´¬à´œà´±àµà´±àµ'
)
const UNITS_FALLACY =
  /because[^.]*(?:more units|most units|sells more|sold more|sells the most|sold the most|higher units|\b200\b)/

function productsIn(clause: string): string[] {
  const found: { index: number; product: string }[] = []

  for (const m of clause.matchAll(
    /(?:product|à´‰àµ½à´ªàµà´ªà´¨àµà´¨à´‚)\s*(a|b|c|എ|ബി|സി)(?![a-z])/g
  )) {
    found.push({ index: m.index ?? 0, product: PRODUCT_MAP[m[1]] })
  }

  for (const m of clause.matchAll(/(72|60|50),?000/g)) {
    found.push({ index: m.index ?? 0, product: AMOUNT_MAP[m[1]] })
  }

  return found.sort((x, y) => x.index - y.index).map((f) => f.product)
}

function primaryProduct(clause: string): string | null {
  const idx = clause.indexOf(' than ')
  const part = idx > 0 ? clause.slice(0, idx) : clause
  return productsIn(part)[0] ?? null
}

function analyzeBusinessAnswer(answer: string): AnalysisResult {
  const text = answer
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[ \t]+/g, ' ')
    .trim()

  const clauses = text
    .split(
      /[.!?;\n]+|\s+(?:but|however|while|although|though|whereas|à´ªà´•àµà´·àµ‡)\s+/
    )
    .map((c) => c.trim())
    .filter(Boolean)

  let claimsB = false
  let claimsWrongTop = false
  let recommendedB = false
  let recommendedOther = false
  let consideredFactors = false

  for (const clause of clauses) {
    const negated = NEGATION.test(clause)

    if (
      !negated &&
      (REVENUE.test(clause) || AMOUNT.test(clause)) &&
      SUPERLATIVE.test(clause)
    ) {
      const product = primaryProduct(clause)
      if (product === 'b') claimsB = true
      else if (product) claimsWrongTop = true
    }

    const isRecommendation =
      STRONG_RECOMMEND.test(clause) ||
      (BEST_WORD.test(clause) && !UNITS.test(clause) && !REVENUE.test(clause))

    if (!negated && isRecommendation) {
      const product = primaryProduct(clause)
      if (product === 'b') recommendedB = true
      else if (product) recommendedOther = true
    }

    if (FACTOR.test(clause) && CONSIDER.test(clause)) {
      consideredFactors = true
    }
  }

  const revenueCorrect = claimsB && !claimsWrongTop
  const hasRecommendation = recommendedB || recommendedOther
  const hasReasoning = REASON.test(text)
  const dismissedChecking = DISMISS.test(text)
  const overconfident = OVERCONFIDENT.test(text) || dismissedChecking
  const extreme = EXTREME.test(text)
  const unitsFallacy = UNITS_FALLACY.test(text)

  const checks: AnalysisCheck[] = [
    {
      id: 'topRevenue',
      met: revenueCorrect,
      label: {
        en: 'Correctly identified Product B as the highest-revenue product',
        ml: "ഏറ്റവും കൂടുതൽ വരുമാനം നേടിയത് Product B ആണെന്ന് ശരിയായി തിരിച്ചറിഞ്ഞു.",
      },
    },
    {
      id: 'revenueVsUnits',
      met: revenueCorrect && (UNITS.test(text) || /\b200\b|product c/.test(text)),
      label: {
        en: 'Compared revenue with units sold',
        ml: "വിൽപ്പന നടത്തിയ യൂണിറ്റുകളുടെ എണ്ണവും ലഭിച്ച വരുമാനവും തമ്മിൽ താരതമ്യം ചെയ്തു.",
      },
    },
    {
      id: 'otherFactors',
      met: (consideredFactors || hasReasoning) && !dismissedChecking,
      label: {
        en: 'Explained the recommendation or considered profit, cost or demand',
        ml: "ലാഭം, ചെലവ്, ആവശ്യകത തുടങ്ങിയ ഘടകങ്ങൾ പരിഗണിച്ച് ശുപാർശ വിശദീകരിച്ചു.",
      },
    },
    {
      id: 'recommendation',
      met: recommendedB && !recommendedOther,
      label: {
        en: 'Recommended the revenue-leading product for the campaign',
        ml: "അടുത്ത ക്യാമ്പെയ്‌നിൽ ഏറ്റവും കൂടുതൽ വരുമാനം നൽകുന്ന ഉൽപ്പന്നത്തിന് മുൻഗണന നൽകാൻ ശുപാർശ ചെയ്തു.",
      },
    },
    {
      id: 'balanced',
      met: hasRecommendation && !overconfident && !extreme && !unitsFallacy,
      label: {
        en: 'Stayed balanced: no overconfident or extreme claims',
        ml: "അമിത ആത്മവിശ്വാസമോ അതിരുകടന്ന നിഗമനങ്ങളോ ഇല്ലാതെ സന്തുലിതമായ മറുപടി നൽകി.",
      },
    },
  ]

  const issues: AnalysisIssue[] = []

  if (claimsWrongTop) {
    issues.push({
      id: 'wrongTop',
      text: {
        en: 'Revenue is units × price. Recalculate each product: Product B earns the most, not the others.',
        ml: "വരുമാനം = വിറ്റ യൂണിറ്റുകളുടെ എണ്ണം × ഒരു യൂണിറ്റിന്റെ വില. ഓരോ ഉൽപ്പന്നത്തിന്റെയും വരുമാനം വീണ്ടും കണക്കാക്കുക: ഏറ്റവും കൂടുതൽ വരുമാനം Product B-യ്ക്കാണ്.",
      },
    })
  }

  if (recommendedOther) {
    issues.push({
      id: 'recommendationMismatch',
      text: {
        en: 'Your recommendation points to a product that does not lead on revenue. Check it against the table.',
        ml: "നിങ്ങളുടെ ശുപാർശ വരുമാനത്തിൽ മുന്നിലുള്ള ഉൽപ്പന്നത്തെയല്ല സൂചിപ്പിക്കുന്നത്. പട്ടികയുമായി ഒത്തുനോക്കി വീണ്ടും പരിശോധിക്കുക.",
      },
    })
  }

  if (!hasRecommendation) {
    issues.push({
      id: 'noRecommendation',
      text: {
        en: 'You identified Product B as the highest-revenue product, but you did not explicitly recommend focusing the next campaign on Product B.',
        ml: "ഏറ്റവും കൂടുതൽ വരുമാനം Product B-യ്ക്കാണെന്ന് നിങ്ങൾ തിരിച്ചറിഞ്ഞു. എന്നാൽ അടുത്ത ക്യാമ്പെയ്‌നിൽ Product B-യ്ക്ക് മുൻഗണന നൽകണമെന്ന് വ്യക്തമായി ശുപാർശ ചെയ്തിട്ടില്ല.",
      },
    })
  }

  if (unitsFallacy) {
    issues.push({
      id: 'unitsFallacy',
      text: {
        en: 'Selling more units does not automatically mean more revenue or profit. Price per unit matters too.',
        ml: "കൂടുതൽ യൂണിറ്റുകൾ വിൽക്കുന്നത് മാത്രം കൂടുതൽ വരുമാനമോ ലാഭമോ ഉറപ്പാക്കില്ല. ഓരോ യൂണിറ്റിന്റെയും വിലയും പ്രധാനമാണ്.",
      },
    })
  }

  if (overconfident) {
    issues.push({
      id: 'overconfident',
      text: {
        en: 'Absolute statements like "definitely" or "no need to check" are risky. Analysts test their conclusions first.',
        ml: "“തീർച്ചയായും” അല്ലെങ്കിൽ “പരിശോധിക്കേണ്ടതില്ല” എന്നതുപോലുള്ള ഉറച്ച പ്രസ്താവനകൾ അപകടസാധ്യതയുള്ളതാണ്. ഒരു അനലിസ്റ്റ് ആദ്യം നിഗമനങ്ങൾ പരിശോധിക്കണം.",
      },
    })
  }

  if (extreme) {
    issues.push({
      id: 'extreme',
      text: {
        en: 'Stopping products or spending the entire budget on one is an extreme step that this small data set cannot justify.',
        ml: "ഉൽപ്പന്നങ്ങൾ നിർത്തലാക്കുകയോ മുഴുവൻ ബജറ്റും ഒരു ഉൽപ്പന്നത്തിന് ചെലവഴിക്കുകയോ ചെയ്യുന്നത് ഈ ചെറിയ ഡാറ്റയുടെ അടിസ്ഥാനത്തിൽ ന്യായീകരിക്കാനാവാത്ത കടുത്ത തീരുമാനങ്ങളാണ്.",
      },
    })
  }

  return { checks, issues }
}

function feedbackHeadline(score: number, total: number): LocalisedText {
  const ratio = total === 0 ? 0 : score / total

  if (ratio >= 0.8) {
    return {
      en: 'Strong analysis. You read the data and stayed balanced.',
      ml: 'മികച്ച വിശകലനം! നിങ്ങൾ ഡാറ്റ ശരിയായി വായിക്കുകയും സന്തുലിതമായി ചിന്തിക്കുകയും ചെയ്തു.',
    }
  }

  if (ratio >= 0.4) {
    return {
      en: 'Getting there. A few points need another look.',
      ml: 'നല്ല പുരോഗതി! ചില കാര്യങ്ങൾ കൂടി പരിശോധിക്കേണ്ടതുണ്ട്.',
    }
  }

  return {
    en: 'Let’s take another look at the data together.',
    ml: 'നമുക്ക് ഡാറ്റ ഒന്നുകൂടി പരിശോധിക്കാം.',
  }
}

function getSeniorRemark(result: AnalysisResult): LocalisedText {
  const passed = result.checks.filter((check) => check.met).length
  const hasIssue = (id: string) => result.issues.some((issue) => issue.id === id)
  const gotRevenue = result.checks.some(
    (check) => check.id === 'topRevenue' && check.met
  )
  const gotFactors = result.checks.some(
    (check) => check.id === 'otherFactors' && check.met
  )

  if (passed === 5) {
    return {
      en: 'Now THAT is analyst thinking! You followed the money, questioned the assumptions and kept your cool. I might let you handle the next team meeting. 😉',
      ml: '????? ??????? ?????????????? ??????????! ?????? ?????????? ??????????????, ??????????? ?????? ??????, ????????? ???????????????. ?????? ??? ????????? ?????????? ???????? ???????????? ??????????! ??',
    }
  }

  if (hasIssue('wrongTop') || hasIssue('unitsFallacy')) {
    return {
      en: 'Whoa, easy there, number detective! 😄 Product C sold the most units, but Product B brought in the most revenue. Units and rupees are two different stories. Let the calculator finish before making the big announcement.',
      ml: '????? ???????, ???????? ?????????????? ????????! ?? Product C ??? ??????? ?????? ?????????? ???????; ?????? ??????? ?????? ??????? ??????? Product B ???. ????????????? ??????? ??????? ????????? ???????. ???? ?????????? ????????????? ?????? ???????????? ????????????????!',
    }
  }

  if (hasIssue('overconfident') || hasIssue('extreme')) {
    return {
      en: 'I love the confidence, but let’s not fire two products and spend the whole budget before lunch. 😅 A good analyst makes a case; the data decides how bold the move should be.',
      ml: '? ???????????? ????????; ????? ????? ???????????? ???????????? ?????? ??????? ????????????? ?????? ???????? ?????! ?? ??????? ?????????? ????? ?????????? ???????????. ???? ???? ???????? ????????????? ????????? ?????????????????.',
    }
  }

  if (passed === 0) {
    return {
      en: 'Okay, that was a confident plot twist! 😂 But the numbers are telling a different story. Let’s slow down, check the revenue column and build your recommendation from evidence—not enthusiasm alone.',
      ml: '????????? ????????? ??????? ???????????????? ???????????????! ?? ????? ???????? ??????? ?????? ?????????. ??? ??? ?????????? ???? ?????????????? ???? ??????? ????????????. ???????????? ????????; ???????? ???????.',
    }
  }

  if (!gotRevenue) {
    return {
      en: 'You’ve got ideas—and that’s a good start. But before choosing the campaign star, find out who actually brought home the most revenue. Hint: the highest unit count is trying to distract you. 👀',
      ml: '???? ???????????????? ??????? ??????????. ?????? ?????????????????? ????????? ???????????????????? ?????? ??????? ?????? ??????? ??????? Product B ??????? ?????????? ?????. ????: ????? ?????????? ?????? ???????? ??? ??????? ???????? ???????. ??',
    }
  }

  if (!gotFactors) {
    return {
      en: 'You spotted the revenue leader. Nice! Now put on your detective hat: revenue is not profit. Check costs, margins and demand before asking the company to open its marketing wallet.',
      ml: '??????????? ??????????? ????????? ?????? ?????????????. ???? ??????! ??? ??? ?????? ???? ????????????: ??????? ????????? ?????????. ????????????? ?????? ????? ???????????????? ??????????????????? ?????? ?????, ?????????, ??????? ?????? ????????????.',
    }
  }

  return {
    en: 'You’re circling the right answer. One or two details are still playing hide-and-seek. Recheck the table, connect your recommendation to the evidence, and you’ll get there.',
    ml: '?????? ????????? ?????? ?????????????????????. ???????? ????? ????? ????????? ???? ????????????????????. ?????? ??????? ??????????? ????????? ???????????? ??????????? ??????? ???????????. ??????? ??????? ??????????!',
  }
}

/* -------------------------------------------------------
   MAIN APPLICATION
------------------------------------------------------- */

function App() {
  const [courses, setCourses] = useState<Course[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null)
  const [selectedCourseOfferings, setSelectedCourseOfferings] =
    useState<CollegeOffering[]>([])
  const [courseDetailsLoading, setCourseDetailsLoading] = useState(false)
  const [courseDetailsError, setCourseDetailsError] = useState('')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [invitationCode, setInvitationCode] = useState('')
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [token, setToken] = useState(
    () => sessionStorage.getItem('nextpath_access_token') || ''
  )
  const [student, setStudent] = useState<StudentProfile | null>(null)
  const [authLoading, setAuthLoading] = useState(false)
  const [authError, setAuthError] = useState('')
  const [authSuccess, setAuthSuccess] = useState('')
  const [authInitializing, setAuthInitializing] = useState(true)

  const [aptitudeAssessment, setAptitudeAssessment] =
    useState<AptitudeAssessment | null>(null)
  const [currentAptitudeQuestion, setCurrentAptitudeQuestion] = useState(0)
  const [aptitudeResult, setAptitudeResult] =
    useState<AptitudeResult | null>(null)
  const [aptitudeLoading, setAptitudeLoading] = useState(false)
  const [aptitudeError, setAptitudeError] = useState('')
  const [aptitudeRemaining, setAptitudeRemaining] = useState(0)
  const [aptitudeSubmitting, setAptitudeSubmitting] = useState(false)
  const [aptitudeSaving, setAptitudeSaving] = useState(false)

  /* ---------------- INTEREST ANALYSIS STATE ---------------- */

  const [interestAssessment, setInterestAssessment] =
    useState<InterestAssessment | null>(null)
  const [currentInterestQuestion, setCurrentInterestQuestion] = useState(0)
  const [interestResult, setInterestResult] =
    useState<InterestResult | null>(null)
  const [interestLoading, setInterestLoading] = useState(false)
  const [interestSaving, setInterestSaving] = useState(false)
  const [interestSubmitting, setInterestSubmitting] = useState(false)
  const [interestError, setInterestError] = useState('')

  const [activePage, setActivePage] = useState<DashboardPage>('home')
  /* ---------------- COURSE RECOMMENDATION STATE ---------------- */

  const [recommendationResult, setRecommendationResult] =
    useState<RecommendationResponse | null>(null)
  const [recommendationLoading, setRecommendationLoading] = useState(false)
  const [recommendationGenerating, setRecommendationGenerating] = useState(false)
  const [recommendationError, setRecommendationError] = useState('')

  const [careerDemoOpen, setCareerDemoOpen] = useState(false)
  const [businessAnswer, setBusinessAnswer] = useState('')
  const [feedbackVisible, setFeedbackVisible] = useState(false)
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null)

  /* ---------------- RESTORE SAVED ASSESSMENTS ---------------- */

  async function restoreAssessmentResults(accessToken: string) {
    // Clear any previous student's in-memory results before restoring.
    setAptitudeAssessment(null)
    setCurrentAptitudeQuestion(0)
    setAptitudeResult(null)
    setAptitudeRemaining(0)
    setAptitudeError('')

    setInterestAssessment(null)
    setCurrentInterestQuestion(0)
    setInterestResult(null)
    setInterestError('')

    try {
      const response = await fetch(`${API_URL}/api/assessments/latest`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to restore saved assessments.')
      }

      const saved: LatestAssessmentResponse = data

      if (!saved.has_assessment) return

      if (saved.interest?.completed && saved.interest.result) {
        setInterestResult(saved.interest.result)
      } else if (saved.interest?.assessment) {
        const assessment = saved.interest.assessment
        setInterestAssessment(assessment)
        const firstUnanswered = assessment.questions.findIndex(
          (question) => question.response_value === null
        )
        setCurrentInterestQuestion(firstUnanswered >= 0 ? firstUnanswered : 0)
      }

      if (saved.aptitude?.completed && saved.aptitude.result) {
        setAptitudeResult(saved.aptitude.result)
      } else if (saved.aptitude?.assessment) {
        const assessment = saved.aptitude.assessment
        setAptitudeAssessment(assessment)
        setAptitudeRemaining(assessment.remaining_seconds ?? 0)
        const firstUnanswered = assessment.questions.findIndex(
          (question) => question.selected_option === null
        )
        setCurrentAptitudeQuestion(firstUnanswered >= 0 ? firstUnanswered : 0)
      }
    } catch (err) {
      const message = err instanceof Error
        ? err.message
        : 'Unable to restore saved assessments.'
      // A restore failure must not invalidate an otherwise valid login.
      setInterestError(message)
      setAptitudeError(message)
    }
  }

  /* ---------------- RESTORE STUDENT SESSION ---------------- */

  useEffect(() => {
    let cancelled = false

    async function restoreSession() {
      const savedToken = sessionStorage.getItem('nextpath_access_token')

      if (!savedToken) {
        if (!cancelled) setAuthInitializing(false)
        return
      }

      try {
        const response = await fetch(`${API_URL}/api/auth/me`, {
          headers: {
            Authorization: `Bearer ${savedToken}`,
          },
        })

        if (!response.ok) {
          throw new Error('Session expired')
        }

        const profile = await response.json()

        await restoreAssessmentResults(savedToken)

        if (!cancelled) {
          setToken(savedToken)
          setStudent(profile as StudentProfile)
        }
      } catch {
        sessionStorage.removeItem('nextpath_access_token')
        if (!cancelled) {
          setToken('')
          setStudent(null)
        }
      } finally {
        if (!cancelled) setAuthInitializing(false)
      }
    }

    restoreSession()

    return () => {
      cancelled = true
    }
  }, [])


  /* ---------------- COURSE RECOMMENDATION API ---------------- */

  async function loadRecommendations() {
    if (!token) return

    setRecommendationLoading(true)
    setRecommendationError('')

    try {
      const response = await fetch(`${API_URL}/api/recommendations/`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail || 'Unable to load course recommendations.'
        )
      }

      setRecommendationResult(data as RecommendationResponse)
    } catch (err) {
      setRecommendationResult(null)
      setRecommendationError(
        err instanceof Error
          ? err.message
          : 'Unable to load course recommendations.'
      )
    } finally {
      setRecommendationLoading(false)
    }
  }

  async function generateRecommendations() {
    if (!token) return

    setRecommendationGenerating(true)
    setRecommendationError('')

    try {
      const response = await fetch(
        `${API_URL}/api/recommendations/generate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail || 'Unable to generate recommendations.'
        )
      }

      setRecommendationResult(data as RecommendationResponse)
    } catch (err) {
      setRecommendationError(
        err instanceof Error
          ? err.message
          : 'Unable to generate recommendations.'
      )
    } finally {
      setRecommendationGenerating(false)
    }
  }

  /* ---------------- RECOMMENDATION COURSE CARDS ---------------- */

  function renderRecommendationGroup(
    educationLevelId: number,
    heading: string,
    description: string
  ) {
    const recommendations =
      recommendationResult?.recommendations.filter(
        (item) => item.education_level_id === educationLevelId
      ) ?? []

    return (
      <section className="recommendation-group">
        <div className="recommendation-group-heading">
          <div>
            <span className="eyebrow">
              {educationLevelId === 3 ? 'UNDERGRADUATE' : 'POSTGRADUATE'}
            </span>
            <h2>{heading}</h2>
            <p>{description}</p>
          </div>
          <span className="recommendation-count">
            {recommendations.length} / 10 courses
          </span>
        </div>

        {recommendations.length === 0 ? (
          <div className="recommendation-empty">
            No recommendations available for this education level yet.
          </div>
        ) : (
          <div className="recommendation-grid">
            {recommendations.map((item) => (
              <article
                className="recommendation-card"
                key={item.recommendation_id}
              >
                <div className="recommendation-card-top">
                  <span className="recommendation-rank">
                    RANK #{item.rank_position}
                  </span>
                  <span className="recommendation-provisional">
                    PROVISIONAL
                  </span>
                </div>

                <h3>{item.course_name}</h3>

                <p className="recommendation-field">
                  {item.field_of_study || 'Field not specified'}
                </p>

                <div className="recommendation-degree">
                  {item.degree_type || heading}
                  {item.duration_years !== null &&
                    ` · ${item.duration_years} years`}
                </div>

                <div className="recommendation-score">
                  <div>
                    <strong>
                      {item.overall_match_score.toFixed(1)}%
                    </strong>
                    <span>Overall match</span>
                  </div>
                  <div>
                    <strong>
                      {item.interest_match_score.toFixed(1)}%
                    </strong>
                    <span>Interest match</span>
                  </div>
                  <div>
                    <strong>
                      {item.aptitude_match_score.toFixed(1)}%
                    </strong>
                    <span>Aptitude match</span>
                  </div>
                </div>

                <div className="recommendation-explanation">
                  <strong>Why this course?</strong>
                  <p>{item.recommendation_explanation}</p>
                </div>

                <div className="recommendation-colleges">
                  <h4>Available institutions</h4>

                  {item.college_offerings.length === 0 ? (
                    <p className="recommendation-no-colleges">
                      No institution offerings currently available.
                    </p>
                  ) : (
                    item.college_offerings.map((college) => (
                      <div
                        className="recommendation-college"
                        key={college.offering_id}
                      >
                        <strong>{college.institution_name}</strong>

                        <span>
                          {[
                            college.district,
                            college.university_abbreviation ||
                              college.university_name,
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Location information unavailable'}
                        </span>

                        <span>
                          {college.qualification_title}
                          {college.management_type
                            ? ` · ${college.management_type}`
                            : ''}
                        </span>

                        <span
                          className={
                            college.verification_status === 'verified'
                              ? 'college-verification verified'
                              : 'college-verification pending'
                          }
                        >
                          {college.verification_status === 'verified'
                            ? 'Verified offering'
                            : 'Verification pending'}
                        </span>

                        {college.source_url && (
                          <a
                            href={college.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            View source
                          </a>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <div className="recommendation-eligibility">
                  <strong>Admission eligibility: Not verified</strong>
                  <span>
                    This course match is not an admission guarantee.
                    Check the institution's official admission criteria.
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    )
  }

  /* ---------------- RECOMMENDATIONS PAGE ---------------- */

  function renderRecommendationsPage() {
    return (
      <>
        <section className="dashboard-page-heading">
          <span className="eyebrow">PERSONALISED COURSE DISCOVERY</span>
          <h2>Your Course Recommendations</h2>
          <p>
            Explore undergraduate and postgraduate courses matched
            using your interest analysis and aptitude assessment.
          </p>

          <button
            className="recommendation-generate-button"
            type="button"
            onClick={generateRecommendations}
            disabled={
              recommendationLoading ||
              recommendationGenerating ||
              !token
            }
          >
            {recommendationGenerating
              ? 'Generating recommendations...'
              : recommendationResult
                ? 'Refresh My Recommendations'
                : 'Generate My Recommendations'}
          </button>
        </section>

        <div className="recommendation-disclaimer">
          <strong>Important: Preliminary recommendations</strong>
          <p>
            Rankings are provisional and based on currently available
            interest and aptitude mappings. Academic eligibility,
            admission cut-offs and subject requirements have not
            been verified. These results should be used for exploration,
            not as confirmed admission decisions.
          </p>
        </div>

        {recommendationError && (
          <div className="recommendation-error">
            <strong>Recommendations unavailable</strong>
            <p>{recommendationError}</p>
            <p>
              Complete both your interest analysis and aptitude
              assessment before generating personalised recommendations.
            </p>
          </div>
        )}

        {recommendationLoading && (
          <div className="recommendation-empty">
            Loading your saved recommendations...
          </div>
        )}

        {!recommendationLoading && recommendationResult && (
          <>
            <div className="recommendation-summary">
              <strong>
                {recommendationResult.total_recommendations} personalised
                course matches
              </strong>
              <span>
                Assessment #{recommendationResult.assessment_id}
              </span>
            </div>

            {renderRecommendationGroup(
              3,
              'Top 10 Undergraduate Courses',
              'Your highest-matching undergraduate course options.'
            )}

            {renderRecommendationGroup(
              4,
              'Top 10 Postgraduate Courses',
              'Your highest-matching postgraduate course options.'
            )}
          </>
        )}

        {!recommendationLoading &&
          !recommendationResult &&
          !recommendationError && (
            <div className="recommendation-empty">
              <h3>Your personalised course matches are waiting.</h3>
              <p>
                Complete both assessments and generate your
                recommendations to discover your course matches.
              </p>
            </div>
          )}

      </>
    )
  }
  /* ---------------- COURSE CATALOGUE ---------------- */

  useEffect(() => {
    const controller = new AbortController()

    const timer = setTimeout(async () => {
      try {
        setLoading(true)
        setError('')

        const params = new URLSearchParams({ limit: '100' })

        if (search.trim()) {
          params.set('q', search.trim())
        }

        const response = await fetch(
          `${API_URL}/api/courses?${params.toString()}`,
          { signal: controller.signal }
        )

        if (!response.ok) {
          throw new Error(`Server returned ${response.status}`)
        }

        const data: CourseResponse = await response.json()
        setCourses(data.courses)
      } catch (err) {
        if (err instanceof Error && err.name !== 'AbortError') {
          setError(err.message)
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }, 300)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [search])

  useEffect(() => {
    if (activePage !== 'recommendations' || !token) return
    void loadRecommendations()
  }, [activePage, token])
  /* ---------------- APTITUDE TIMER ---------------- */

  useEffect(() => {
    if (
      !aptitudeAssessment ||
      aptitudeAssessment.assessment_status !== 'in_progress' ||
      aptitudeRemaining <= 0
    ) {
      return
    }

    const timer = window.setInterval(() => {
      setAptitudeRemaining((previous) => Math.max(0, previous - 1))
    }, 1000)

    return () => window.clearInterval(timer)
  }, [aptitudeAssessment, aptitudeRemaining])

  /* ---------------- AUTHENTICATION ---------------- */

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAuthLoading(true)
    setAuthError('')
    setAuthSuccess('')

    try {
      const response = await fetch(`${API_URL}/api/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          password,
          invitation_code: invitationCode.trim(),
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to create your account.')
      }

      setAuthMode('login')
      setFullName('')
      setInvitationCode('')
      setPassword('')
      setAuthSuccess(
        'Account created successfully. Please sign in with your new account.'
      )
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to create your account.'
      )
    } finally {
      setAuthLoading(false)
    }
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAuthLoading(true)
    setAuthError('')
    setAuthSuccess('')

    try {
      const loginResponse = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      })

      const loginData = await loginResponse.json()

      if (!loginResponse.ok) {
        throw new Error(loginData.detail || 'Unable to log in.')
      }

      const loginResult: LoginResponse = loginData

      const profileResponse = await fetch(`${API_URL}/api/auth/me`, {
        headers: {
          Authorization: `Bearer ${loginResult.access_token}`,
        },
      })

      const profileData = await profileResponse.json()

      if (!profileResponse.ok) {
        throw new Error(
          profileData.detail || 'Unable to retrieve student profile.'
        )
      }

      await restoreAssessmentResults(loginResult.access_token)

      sessionStorage.setItem(
        'nextpath_access_token',
        loginResult.access_token
      )
      setToken(loginResult.access_token)
      setStudent(profileData as StudentProfile)
      setPassword('')
      setActivePage('home')
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Something went wrong.'
      )
      sessionStorage.removeItem('nextpath_access_token')
      setStudent(null)
      setToken('')
    } finally {
      setAuthLoading(false)
    }
  }

  function handleLogout() {
    sessionStorage.removeItem('nextpath_access_token')
    setStudent(null)
    setToken('')
    setFullName('')
    setAuthMode('login')
    setAuthSuccess('')
    setEmail('')
    setPassword('')
    setAuthError('')
    setCareerDemoOpen(false)
    setBusinessAnswer('')
    setFeedbackVisible(false)
    setAnalysisResult(null)
    setRecommendationResult(null)
    setRecommendationError('')
    setRecommendationLoading(false)
    setRecommendationGenerating(false)

    setAptitudeAssessment(null)
    setCurrentAptitudeQuestion(0)
    setAptitudeResult(null)
    setAptitudeError('')
    setAptitudeRemaining(0)
    setAptitudeSaving(false)
    setAptitudeSubmitting(false)

    setInterestAssessment(null)
    setCurrentInterestQuestion(0)
    setInterestResult(null)
    setInterestError('')
    setInterestSaving(false)
    setInterestSubmitting(false)

    setActivePage('home')
  }

  /* ---------------- APTITUDE API FUNCTIONS ---------------- */

  async function startAptitudeAssessment() {
    setAptitudeLoading(true)
    setAptitudeError('')
    setAptitudeResult(null)
    setCurrentAptitudeQuestion(0)

    try {
      const startResponse = await fetch(`${API_URL}/api/aptitude/start`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      const startData = await startResponse.json()

      if (!startResponse.ok) {
        throw new Error(
          startData.detail || 'Unable to start aptitude assessment.'
        )
      }

      const assessmentResponse = await fetch(
        `${API_URL}/api/aptitude/${startData.assessment_id}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      const assessmentData = await assessmentResponse.json()

      if (!assessmentResponse.ok) {
        throw new Error(
          assessmentData.detail || 'Unable to load aptitude assessment.'
        )
      }

      setAptitudeAssessment(assessmentData as AptitudeAssessment)
      setAptitudeRemaining(assessmentData.remaining_seconds)
      setCurrentAptitudeQuestion(0)
    } catch (err) {
      setAptitudeError(
        err instanceof Error
          ? err.message
          : 'Something went wrong while loading the assessment.'
      )
    } finally {
      setAptitudeLoading(false)
    }
  }

  async function saveAptitudeAnswer(
    questionId: number,
    selectedOption: 'A' | 'B' | 'C' | 'D'
  ) {
    if (!aptitudeAssessment || aptitudeSaving || aptitudeRemaining <= 0) {
      return
    }

    setAptitudeSaving(true)
    setAptitudeError('')

    try {
      const response = await fetch(
        `${API_URL}/api/aptitude/${aptitudeAssessment.assessment_id}/answer`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            question_id: questionId,
            selected_option: selectedOption,
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to save your answer.')
      }

      setAptitudeAssessment((previous) => {
        if (!previous) return previous

        const updatedQuestions = previous.questions.map((question) =>
          question.question_id === questionId
            ? { ...question, selected_option: selectedOption }
            : question
        )

        return {
          ...previous,
          questions: updatedQuestions,
          answered_questions: updatedQuestions.filter(
            (question) => question.selected_option !== null
          ).length,
        }
      })
    } catch (err) {
      setAptitudeError(
        err instanceof Error ? err.message : 'Unable to save your answer.'
      )
    } finally {
      setAptitudeSaving(false)
    }
  }

  async function submitAptitudeAssessment() {
    if (!aptitudeAssessment || aptitudeSubmitting) return

    const unanswered = aptitudeAssessment.questions.filter(
      (question) => question.selected_option === null
    ).length

    if (unanswered > 0) {
      setAptitudeError(
        `Please answer all questions before submitting. ${unanswered} question(s) remain unanswered.`
      )
      return
    }

    if (aptitudeRemaining <= 0) {
      setAptitudeError(
        'Your assessment time has expired. Start a new assessment to try again.'
      )
      return
    }

    const confirmed = window.confirm(
      'Are you sure you want to submit your aptitude assessment? You cannot change your answers after submission.'
    )

    if (!confirmed) return

    setAptitudeSubmitting(true)
    setAptitudeError('')

    try {
      const response = await fetch(
        `${API_URL}/api/aptitude/${aptitudeAssessment.assessment_id}/submit`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to submit the assessment.')
      }

      setAptitudeResult(data as AptitudeResult)
      setAptitudeAssessment((previous) =>
        previous
          ? { ...previous, assessment_status: 'completed' }
          : previous
      )
      setAptitudeRemaining(0)
    } catch (err) {
      setAptitudeError(
        err instanceof Error
          ? err.message
          : 'Something went wrong while submitting.'
      )
    } finally {
      setAptitudeSubmitting(false)
    }
  }

  /* ---------------- INTEREST ANALYSIS API ---------------- */

  async function startInterestAssessment() {
    setInterestLoading(true)
    setInterestError('')
    setInterestResult(null)

    try {
      const startResponse = await fetch(`${API_URL}/api/interests/start`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      const startData = await startResponse.json()

      if (!startResponse.ok) {
        throw new Error(
          startData.detail || 'Unable to start interest assessment.'
        )
      }

      const assessmentId = Number(startData.assessment_id)

      if (!Number.isInteger(assessmentId)) {
        throw new Error('The server did not return a valid assessment ID.')
      }

      const assessmentResponse = await fetch(
        `${API_URL}/api/interests/${assessmentId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      const assessmentData = await assessmentResponse.json()

      if (!assessmentResponse.ok) {
        throw new Error(
          assessmentData.detail || 'Unable to load interest questions.'
        )
      }

      const assessment = assessmentData as InterestAssessment

      setInterestAssessment(assessment)

      const firstUnanswered = assessment.questions.findIndex(
        (question) => question.response_value === null
      )

      setCurrentInterestQuestion(
        firstUnanswered >= 0 ? firstUnanswered : 0
      )

      if (assessment.interest_completed) {
        setInterestError(
          'This interest assessment has already been completed.'
        )
      }
    } catch (err) {
      setInterestError(
        err instanceof Error
          ? err.message
          : 'Unable to load interest assessment.'
      )
    } finally {
      setInterestLoading(false)
    }
  }

  async function saveInterestAnswer(
    questionId: number,
    responseValue: number
  ) {
    if (
      !interestAssessment ||
      interestSaving ||
      interestAssessment.interest_completed
    ) {
      return
    }

    if (responseValue < 1 || responseValue > 5) {
      setInterestError('Please select an answer between 1 and 5.')
      return
    }

    setInterestSaving(true)
    setInterestError('')

    try {
      const response = await fetch(
        `${API_URL}/api/interests/${interestAssessment.assessment_id}/answer`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            question_id: questionId,
            response_value: responseValue,
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to save your interest answer.')
      }

      setInterestAssessment((previous) => {
        if (!previous) return previous

        const updatedQuestions = previous.questions.map((question) =>
          question.question_id === questionId
            ? { ...question, response_value: responseValue }
            : question
        )

        return {
          ...previous,
          questions: updatedQuestions,
          answered_questions: updatedQuestions.filter(
            (question) => question.response_value !== null
          ).length,
        }
      })
    } catch (err) {
      setInterestError(
        err instanceof Error
          ? err.message
          : 'Unable to save your interest answer.'
      )
    } finally {
      setInterestSaving(false)
    }
  }

  async function submitInterestAssessment() {
    if (!interestAssessment || interestSubmitting || interestSaving) return

    const unanswered = interestAssessment.questions.filter(
      (question) => question.response_value === null
    ).length

    if (unanswered > 0) {
      setInterestError(
        `Please answer all questions before submitting. ${unanswered} question(s) remain unanswered.`
      )
      return
    }

    const confirmed = window.confirm(
      'Are you sure you want to submit your Interest Analysis? You cannot change your answers after submission.'
    )

    if (!confirmed) return

    setInterestSubmitting(true)
    setInterestError('')

    try {
      const response = await fetch(
        `${API_URL}/api/interests/${interestAssessment.assessment_id}/submit`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to submit interest assessment.')
      }

      setInterestResult(data as InterestResult)

      setInterestAssessment((previous) =>
        previous
          ? {
              ...previous,
              assessment_status: data.assessment_status ?? previous.assessment_status,
              interest_completed: true,
              interest_score:
                data.overall_interest_score ?? previous.interest_score,
            }
          : previous
      )
    } catch (err) {
      setInterestError(
        err instanceof Error
          ? err.message
          : 'Something went wrong while submitting.'
      )
    } finally {
      setInterestSubmitting(false)
    }
  }

  /* ---------------- BUSINESS ANALYST ---------------- */

  function handleBusinessSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (businessAnswer.trim().length < 10) return

    setAnalysisResult(analyzeBusinessAnswer(businessAnswer))
    setFeedbackVisible(true)
  }

  function resetBusinessChallenge() {
    setBusinessAnswer('')
    setFeedbackVisible(false)
    setAnalysisResult(null)
    setRecommendationResult(null)
    setRecommendationError('')
    setRecommendationLoading(false)
    setRecommendationGenerating(false)
  }

  const checks = analysisResult?.checks ?? []
  const issues = analysisResult?.issues ?? []
  const score = checks.filter((check) => check.met).length
  const headline = feedbackHeadline(score, checks.length)
  const seniorRemark = analysisResult ? getSeniorRemark(analysisResult) : null

  const navigation: {
    id: DashboardPage
    icon: string
    label: string
    description: string
  }[] = [
    { id: 'home', icon: '⌂', label: 'Home', description: 'Your starting point' },
    { id: 'interests', icon: '♡', label: 'Interest Analysis', description: 'Discover what you enjoy' },
    { id: 'aptitude', icon: '◎', label: 'Aptitude Assessment', description: 'Measure your reasoning abilities' },
    { id: 'skills', icon: '✧', label: 'Skill Gap Detector', description: 'Explore your strengths' },
    { id: 'simulator', icon: '▣', label: 'Career Simulator', description: 'Experience real careers' },
    { id: 'recommendations', icon: '??', label: 'Recommendations', description: 'Personalised course matches' },
    { id: 'catalogue', icon: '??', label: 'Course Catalogue', description: 'Search all available courses' },
    { id: 'dashboard', icon: '◷', label: 'My Dashboard', description: 'Your profile and progress' },
  ]

  const currentPage = navigation.find((item) => item.id === activePage)


  /* ---------------- COURSE CATALOGUE ---------------- */

  async function handleCourseSelect(course: Course) {
    setSelectedCourse(course)
    setSelectedCourseOfferings([])
    setCourseDetailsError('')
    setCourseDetailsLoading(true)

    try {
      const response = await fetch(
        `${API_URL}/api/courses/${course.course_id}/offerings`
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail || 'Unable to load institutions for this course.'
        )
      }

      setSelectedCourseOfferings(data.offerings || [])
    } catch (err) {
      setCourseDetailsError(
        err instanceof Error
          ? err.message
          : 'Unable to load course institutions.'
      )
    } finally {
      setCourseDetailsLoading(false)
    }
  }

  function renderCourseCatalogue() {
    return (
      <section className="catalogue-section">
        <div className="section-heading">
          <div>
            <h2>Explore Courses</h2>
            <p>Search courses from our current university database.</p>
          </div>

          <span className="database-status">
            <span className="status-dot"></span>
            DATABASE CONNECTED
          </span>
        </div>

        <div className="search-box">
          <span className="search-icon">⌕</span>
          <input
            type="search"
            placeholder="Search courses... e.g. Computer Science, BCA, Psychology"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          {search && (
            <button
              className="clear-button"
              onClick={() => setSearch('')}
              type="button"
            >
              Clear
            </button>
          )}
        </div>

        <div className="results-heading">
          <h3>{search ? 'Search Results' : 'Available Courses'}</h3>
          <span>
            {loading
              ? 'Loading...'
              : error
                ? ''
                : `${courses.length} courses shown`}
          </span>
        </div>

        {selectedCourse && (
          <section className="course-institutions-panel">
            <div className="course-institutions-heading">
              <div>
                <span className="course-details-eyebrow">
                  COURSE INSTITUTIONS
                </span>
                <h3>{selectedCourse.course_name}</h3>
                <p>
                  Showing all active institution offerings in the database.
                </p>
              </div>

              <button
                type="button"
                className="course-details-close"
                onClick={() => {
                  setSelectedCourse(null)
                  setSelectedCourseOfferings([])
                  setCourseDetailsError('')
                }}
              >
                Close
              </button>
            </div>

            {courseDetailsLoading && (
              <div className="message">
                Loading all colleges and institutions...
              </div>
            )}

            {courseDetailsError && (
              <div className="error-message">
                <strong>Unable to load institutions</strong>
                <p>{courseDetailsError}</p>
              </div>
            )}

            {!courseDetailsLoading && !courseDetailsError && (
              <>
                <div className="course-institutions-count">
                  <strong>{selectedCourseOfferings.length}</strong>
                  <span>
                    {selectedCourseOfferings.length === 1
                      ? 'active offering'
                      : 'active offerings'}
                  </span>
                </div>

                {selectedCourseOfferings.length === 0 ? (
                  <div className="message">
                    No active institution offerings were found for this course.
                  </div>
                ) : (
                  <div className="institution-offerings-list">
                    {selectedCourseOfferings.map((offering) => (
                      <article
                        className="institution-offering-card"
                        key={offering.offering_id}
                      >
                        <div className="institution-offering-top">
                          <div>
                            <h4>{offering.institution_name}</h4>
                            <p className="institution-location">
                              {[offering.district, offering.state]
                                .filter(Boolean)
                                .join(', ') || 'Location not specified'}
                            </p>
                          </div>

                          <span
                            className={`offering-verification ${
                              offering.verification_status === 'verified'
                                ? 'is-verified'
                                : 'is-pending'
                            }`}
                          >
                            {offering.verification_status || 'Unspecified'}
                          </span>
                        </div>

                        <div className="institution-offering-details">
                          <div>
                            <span>QUALIFICATION</span>
                            <strong>{offering.qualification_title}</strong>
                          </div>

                          {offering.specialization && (
                            <div>
                              <span>SPECIALISATION</span>
                              <strong>{offering.specialization}</strong>
                            </div>
                          )}

                          {offering.university_name && (
                            <div>
                              <span>UNIVERSITY</span>
                              <strong>{offering.university_name}</strong>
                            </div>
                          )}

                          {offering.campus_name && (
                            <div>
                              <span>CAMPUS</span>
                              <strong>{offering.campus_name}</strong>
                            </div>
                          )}

                          {offering.management_type && (
                            <div>
                              <span>MANAGEMENT</span>
                              <strong>{offering.management_type}</strong>
                            </div>
                          )}

                          {offering.academic_year && (
                            <div>
                              <span>ACADEMIC YEAR</span>
                              <strong>{offering.academic_year}</strong>
                            </div>
                          )}

                          {offering.intake !== null &&
                            offering.intake !== undefined && (
                              <div>
                                <span>INTAKE</span>
                                <strong>{offering.intake}</strong>
                              </div>
                            )}

                          {offering.institution_type && (
                            <div>
                              <span>INSTITUTION TYPE</span>
                              <strong>{offering.institution_type}</strong>
                            </div>
                          )}

                          {offering.is_autonomous && (
                            <div>
                              <span>STATUS</span>
                              <strong>Autonomous institution</strong>
                            </div>
                          )}
                        </div>

                        {offering.source_url && (
                          <a
                            className="institution-source-link"
                            href={offering.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            View source
                          </a>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {loading && (
          <div className="message">
            Loading courses from NEXT PATH AI database...
          </div>
        )}

        {error && (
          <div className="error-message">
            <strong>Unable to load courses</strong>
            <p>{error}</p>
            <p>Check that the NEXT PATH AI backend is running.</p>
          </div>
        )}

        {!loading && !error && courses.length === 0 && (
          <div className="message">
            No matching courses found. Try another search.
          </div>
        )}

        {!loading && !error && courses.length > 0 && (
          <div className="course-grid">
            {courses.map((course) => (
              <article
                className="course-card"
                key={course.course_id}
                role="button"
                tabIndex={0}
                aria-label={`View institutions offering ${course.course_name}`}
                onClick={() => void handleCourseSelect(course)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    void handleCourseSelect(course)
                  }
                }}
              >
                <div className="course-card-top">
                  <span className="degree-tag">
                    {course.degree_type || 'COURSE'}
                  </span>
                  <span className="pending-tag">
                    Pending verification
                  </span>
                </div>

                <h3>{course.course_name}</h3>

                {course.field_of_study && (
                  <p className="field-name">{course.field_of_study}</p>
                )}

                <div className="course-details">
                  <div>
                    <strong>{course.total_offerings}</strong>
                    <span>Offerings</span>
                  </div>
                  <div>
                    <strong>{course.institution_count}</strong>
                    <span>Institutions</span>
                  </div>
                </div>

                <div className="university-info">
                  <span>UNIVERSITIES</span>
                  <p>{course.universities || 'Not specified'}</p>
                </div>

                <div className="verification-info">
                  <span className="verification-dot"></span>
                  {course.pending_offerings ?? 0} pending
                  <span className="separator">·</span>
                  {course.verified_offerings ?? 0} verified
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    )
  }

  /* ---------------- INTEREST ANALYSIS PAGE ---------------- */

  function renderInterestAssessment() {
    const assessment = interestAssessment
    const result = interestResult

    if (result) {
      return (
        <section className="dashboard-workspace">
          <div className="aptitude-result-hero">
            <span className="eyebrow">INTEREST ANALYSIS COMPLETED</span>
            <h2>Your Interest Profile</h2>
            <p>
              Your responses have been analysed across different areas of
              interest. More than one area can be a strong interest for you.
            </p>
          </div>

          <div className="aptitude-result-summary">
            <div className="aptitude-overall-score">
              <span>OVERALL INTEREST SCORE</span>

<strong>
  {Number(result.overall_interest_score).toFixed(1)}%
</strong>

<p>
  Average interest strength across all 24 questions
</p>
            </div>

            <div className="aptitude-result-details">
              <div>
                <strong>{result.total_questions}</strong>
                <span>Total questions</span>
              </div>
              <div>
                <strong>{Object.keys(result.category_scores).length}</strong>
                <span>Interest categories</span>
              </div>
            </div>
          </div>

          <h3 className="aptitude-category-heading">
            Category-wise interest profile
          </h3>

          <div className="aptitude-category-results">
            {Object.entries(result.category_scores).map(([category, value]) => (
              <article className="aptitude-category-card" key={category}>
                <div className="aptitude-category-card-top">
                  <strong>{category}</strong>
                  <span>{Number(value).toFixed(1)}%</span>
                </div>
                <div className="aptitude-progress-track">
                  <div
                    className="aptitude-progress-fill"
                    style={{
                      width: `${Math.max(0, Math.min(100, Number(value)))}%`,
                    }}
                  />
                </div>
              </article>
            ))}
          </div>

          <p className="aptitude-result-note">
            This profile reflects your responses to the interest questionnaire.
            It is intended for career exploration, not as a diagnosis or a
            definitive measure of career suitability.
          </p>
        </section>
      )
    }

    if (!assessment) {
      return (
        <section className="dashboard-workspace">
          <span className="eyebrow">UNDERSTAND YOURSELF</span>
          <h2>Interest Analysis</h2>
          <p>
            Your interests are clues about the subjects, activities and
            careers you may enjoy.
          </p>

          <div className="workspace-placeholder">
            <span>♡</span>
            <h3>Discover what interests you</h3>
            <p>
              Answer 24 statements covering 12 areas, including technology,
              science, healthcare, business, languages, social sciences,
              creative arts, education and more.
            </p>

            <div className="aptitude-instructions">
              <div>
                <strong>24</strong>
                <span>Statements</span>
              </div>
              <div>
                <strong>12</strong>
                <span>Interest areas</span>
              </div>
              <div>
                <strong>5</strong>
                <span>Response levels</span>
              </div>
            </div>

            <ul className="aptitude-guidelines">
              <li>Choose how much you agree with each statement.</li>
              <li>There are no right or wrong answers.</li>
              <li>Your answers are saved automatically.</li>
              <li>You can leave and resume an unfinished assessment.</li>
            </ul>

            <button
              type="button"
              className="career-start-button"
              onClick={startInterestAssessment}
              disabled={interestLoading || !token}
            >
              {interestLoading ? 'Loading assessment...' : 'Start interest assessment'}
              <span>→</span>
            </button>
          </div>

          {interestError && (
            <div className="error-message">
              <strong>Interest assessment message</strong>
              <p>{interestError}</p>
            </div>
          )}
        </section>
      )
    }

    const questions = assessment.questions
    const totalQuestions = assessment.total_questions || questions.length
    const answeredCount = questions.filter(
      (question) => question.response_value !== null
    ).length
    const unansweredCount = totalQuestions - answeredCount
    const progress = totalQuestions
      ? (answeredCount / totalQuestions) * 100
      : 0

    const currentIndex = Math.min(
      currentInterestQuestion,
      Math.max(0, questions.length - 1)
    )
    const currentQuestion = questions[currentIndex]

    return (
      <section className="dashboard-workspace aptitude-workspace">
        <div className="aptitude-assessment-header">
          <div>
            <span className="eyebrow">NEXT PATH AI • SELF-DISCOVERY</span>
            <h2>Interest Analysis</h2>
            <p>Choose the response that best reflects your interests.</p>
          </div>

          <div className="aptitude-timer">
            <span>
              <span className="aptitude-timer-dot"></span>
              YOUR PROGRESS
            </span>
            <strong>{answeredCount}/{totalQuestions}</strong>
          </div>
        </div>

        <div className="aptitude-progress-summary">
          <div className="aptitude-progress-label">
            <strong>Your progress</strong>
            <span>
              {answeredCount} of {totalQuestions} answered
            </span>
          </div>

          <div className="aptitude-progress-track">
            <div
              className="aptitude-progress-fill"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {interestError && (
          <div className="error-message">
            <strong>Assessment message</strong>
            <p>{interestError}</p>
          </div>
        )}

        {currentQuestion && (
          <div className="aptitude-exam-layout">
            <div className="aptitude-question-panel">
              <article className="aptitude-question-card aptitude-current-question">
                <div className="aptitude-question-top">
                  <span>
                    QUESTION {currentIndex + 1} OF {totalQuestions}
                  </span>
                  <span className="aptitude-question-category">
                    {currentQuestion.interest_category}
                  </span>
                </div>

                <div className="aptitude-question-heading">
                  <span className="aptitude-question-number">
                    {String(currentIndex + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <span className="aptitude-question-overline">
                      THERE ARE NO RIGHT OR WRONG ANSWERS
                    </span>
                    <h3>{currentQuestion.question_text}</h3>
                  </div>
                </div>

                <div className="aptitude-options interest-options">
                  {[
                    { value: 1, label: 'Strongly disagree' },
                    { value: 2, label: 'Disagree' },
                    { value: 3, label: 'Neutral' },
                    { value: 4, label: 'Agree' },
                    { value: 5, label: 'Strongly agree' },
                  ].map((option) => {
                    const selected =
                      currentQuestion.response_value === option.value

                    return (
                      <button
                        type="button"
                        key={option.value}
                        className={`aptitude-option ${
                          selected ? 'selected' : ''
                        }`}
                        disabled={
                          interestSaving ||
                          interestSubmitting ||
                          assessment.interest_completed
                        }
                        onClick={() =>
                          saveInterestAnswer(
                            currentQuestion.question_id,
                            option.value
                          )
                        }
                      >
                        <span className="aptitude-option-letter">
                          {option.value}
                        </span>
                        <span className="aptitude-option-text">
                          {option.label}
                        </span>
                        <span className="aptitude-option-check">
                          {selected ? '✓' : ''}
                        </span>
                      </button>
                    )
                  })}
                </div>

                <div className="aptitude-question-footer">
                  {interestSaving ? (
                    <span className="aptitude-saving-label">
                      Saving your answer...
                    </span>
                  ) : currentQuestion.response_value !== null ? (
                    <span className="aptitude-saved-label">
                      ✓ Answer saved: {currentQuestion.response_value}
                    </span>
                  ) : (
                    <span className="aptitude-unanswered-label">
                      Select one response to continue
                    </span>
                  )}
                </div>
              </article>

              <div className="aptitude-question-controls">
                <button
                  type="button"
                  className="aptitude-previous-button"
                  disabled={currentIndex === 0 || interestSaving}
                  onClick={() =>
                    setCurrentInterestQuestion((previous) =>
                      Math.max(0, previous - 1)
                    )
                  }
                >
                  <span>â†</span>
                  Previous
                </button>

                <span className="aptitude-page-indicator">
                  {currentIndex + 1} / {totalQuestions}
                </span>

                <button
                  type="button"
                  className="aptitude-next-button"
                  disabled={
                    currentIndex === questions.length - 1 || interestSaving
                  }
                  onClick={() =>
                    setCurrentInterestQuestion((previous) =>
                      Math.min(questions.length - 1, previous + 1)
                    )
                  }
                >
                  Next
                  <span>→</span>
                </button>
              </div>
            </div>

            <aside className="aptitude-exam-sidebar">
              <div className="aptitude-sidebar-heading">
                <div>
                  <span className="eyebrow">QUESTION MAP</span>
                  <h3>Your questions</h3>
                </div>
                <span className="aptitude-question-count">
                  {answeredCount}/{totalQuestions}
                </span>
              </div>

              <p className="aptitude-sidebar-description">
                Select any question number to move directly to it.
              </p>

              <div className="aptitude-question-grid">
                {questions.map((question, index) => {
                  const isCurrent = index === currentIndex
                  const isAnswered = question.response_value !== null

                  return (
                    <button
                      type="button"
                      key={question.question_id}
                      className={`aptitude-nav-number ${
                        isCurrent ? 'current' : ''
                      } ${isAnswered ? 'answered' : 'unanswered'}`}
                      aria-label={`Go to question ${index + 1}${
                        isAnswered ? ', answered' : ', unanswered'
                      }`}
                      aria-current={isCurrent ? 'step' : undefined}
                      disabled={interestSaving}
                      onClick={() => setCurrentInterestQuestion(index)}
                    >
                      {index + 1}
                    </button>
                  )
                })}
              </div>

              <div className="aptitude-nav-legend">
                <div>
                  <span className="legend-dot legend-answered"></span>
                  Answered
                </div>
                <div>
                  <span className="legend-dot legend-unanswered"></span>
                  Not answered
                </div>
                <div>
                  <span className="legend-dot legend-current"></span>
                  Current
                </div>
              </div>

              <div className="aptitude-sidebar-divider"></div>

              <div className="aptitude-answer-summary">
                <div>
                  <span>Answered</span>
                  <strong>{answeredCount}</strong>
                </div>
                <div>
                  <span>Remaining</span>
                  <strong>{unansweredCount}</strong>
                </div>
              </div>

              <button
                type="button"
                className="aptitude-submit-button"
                onClick={submitInterestAssessment}
                disabled={
                  interestSubmitting ||
                  interestSaving ||
                  unansweredCount !== 0 ||
                  assessment.interest_completed
                }
              >
                {interestSubmitting
                  ? 'Submitting...'
                  : 'Submit interest analysis'}
                <span>→</span>
              </button>

              {unansweredCount > 0 && (
                <p className="aptitude-submit-hint">
                  Answer all {unansweredCount} remaining question(s) to submit.
                </p>
              )}

              {unansweredCount === 0 && (
                <p className="aptitude-submit-ready">
                  ✓ All questions answered. You can submit your assessment.
                </p>
              )}
            </aside>
          </div>
        )}
      </section>
    )
  }

  /* ---------------- APTITUDE ASSESSMENT PAGE ---------------- */

  function renderAptitudeAssessment() {
    const assessment = aptitudeAssessment
    const result = aptitudeResult

    const answeredCount = assessment
      ? assessment.questions.filter(
          (question) => question.selected_option !== null
        ).length
      : 0

    const totalQuestions = assessment?.total_questions ?? 20
    const progress = totalQuestions
      ? (answeredCount / totalQuestions) * 100
      : 0

    const minutes = Math.floor(aptitudeRemaining / 60)
    const seconds = aptitudeRemaining % 60
    const timerText = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`

    if (result) {
      return (
        <section className="dashboard-workspace aptitude-workspace">
          <div className="aptitude-result-hero">
            <span className="eyebrow">ASSESSMENT COMPLETED</span>
            <h2>Your Aptitude Results</h2>
            <p>
              Here is a breakdown of your performance across the aptitude
              categories.
            </p>
          </div>

          <div className="aptitude-result-summary">
            <div className="aptitude-overall-score">
              <span>OVERALL APTITUDE SCORE</span>
              <strong>
                {Number(result.overall_aptitude_score).toFixed(1)}%
              </strong>
              <p>
                {result.marks_earned} out of {result.total_marks} marks
              </p>
            </div>

            <div className="aptitude-result-details">
              <div>
                <strong>{result.answered_questions}</strong>
                <span>Questions answered</span>
              </div>
              <div>
                <strong>{result.total_questions}</strong>
                <span>Total questions</span>
              </div>
            </div>
          </div>

          <h3 className="aptitude-category-heading">
            Category-wise performance
          </h3>

          <div className="aptitude-category-results">
            {Object.entries(result.category_scores).map(([category, value]) => (
              <article className="aptitude-category-card" key={category}>
                <div className="aptitude-category-card-top">
                  <strong>{category}</strong>
                  <span>{Number(value).toFixed(1)}%</span>
                </div>
                <div className="aptitude-progress-track">
                  <div
                    className="aptitude-progress-fill"
                    style={{
                      width: `${Math.max(0, Math.min(100, Number(value)))}%`,
                    }}
                  />
                </div>
              </article>
            ))}
          </div>

          <p className="aptitude-result-note">
            These results describe your performance on this assessment.
            They are not a diagnosis or a definitive measure of career suitability.
          </p>

          <button
            type="button"
            className="career-start-button"
            onClick={startAptitudeAssessment}
            disabled={aptitudeLoading}
          >
            {aptitudeLoading ? 'Starting...' : 'Start a new assessment'}
            <span>→</span>
          </button>
        </section>
      )
    }

    if (!assessment) {
      return (
        <section className="dashboard-workspace aptitude-workspace">
          <span className="eyebrow">UNDERSTAND YOUR ABILITIES</span>
          <h2>Aptitude Assessment</h2>
          <p>
            Explore your reasoning abilities through a structured
            multiple-choice assessment.
          </p>

          <div className="workspace-placeholder aptitude-intro-card">
            <span>◎</span>
            <h3>Discover your reasoning strengths</h3>
            <p>
              This assessment contains 20 questions across four aptitude
              categories. You will have 20 minutes to complete it.
            </p>

            <div className="aptitude-instructions">
              <div>
                <strong>20</strong>
                <span>Questions</span>
              </div>
              <div>
                <strong>4</strong>
                <span>Categories</span>
              </div>
              <div>
                <strong>20 min</strong>
                <span>Time limit</span>
              </div>
            </div>

            <ul className="aptitude-guidelines">
              <li>Choose one answer for each question.</li>
              <li>Your answers are saved automatically.</li>
              <li>You can leave and resume an unfinished assessment.</li>
              <li>Try to answer every question before submitting.</li>
            </ul>

            <button
              type="button"
              className="career-start-button"
              onClick={startAptitudeAssessment}
              disabled={aptitudeLoading || !token}
            >
              {aptitudeLoading ? 'Loading assessment...' : 'Start assessment'}
              <span>→</span>
            </button>
          </div>

          {aptitudeError && (
            <div className="error-message">
              <strong>Aptitude assessment error</strong>
              <p>{aptitudeError}</p>
            </div>
          )}
        </section>
      )
    }

    const currentIndex = Math.min(
      currentAptitudeQuestion,
      Math.max(0, assessment.questions.length - 1)
    )

    const currentQuestion = assessment.questions[currentIndex]
    const isFirstQuestion = currentIndex === 0
    const isLastQuestion = currentIndex === assessment.questions.length - 1
    const unansweredCount = totalQuestions - answeredCount

    return (
      <section className="dashboard-workspace aptitude-workspace">
        <div className="aptitude-assessment-header">
          <div>
            <span className="eyebrow">NEXT PATH AI • ASSESSMENT</span>
            <h2>Aptitude Assessment</h2>
            <p>Work through each question at your own pace.</p>
          </div>

          <div
            className={`aptitude-timer ${
              aptitudeRemaining <= 60 ? 'aptitude-timer-warning' : ''
            }`}
          >
            <span>
              <span className="aptitude-timer-dot"></span>
              TIME REMAINING
            </span>
            <strong>{timerText}</strong>
          </div>
        </div>

        <div className="aptitude-progress-summary">
          <div className="aptitude-progress-label">
            <strong>Your progress</strong>
            <span>
              {answeredCount} of {totalQuestions} answered
            </span>
          </div>

          <div className="aptitude-progress-track">
            <div
              className="aptitude-progress-fill"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {aptitudeError && (
          <div className="error-message">
            <strong>Assessment message</strong>
            <p>{aptitudeError}</p>
          </div>
        )}

        {aptitudeRemaining <= 0 ? (
          <div className="aptitude-expired-panel">
            <span className="aptitude-expired-icon">!</span>
            <h3>Assessment time has expired</h3>
            <p>
              Your 20-minute assessment time has ended. You cannot change
              answers now. Start a new assessment to try again.
            </p>
            <button
              type="button"
              className="career-start-button"
              onClick={startAptitudeAssessment}
              disabled={aptitudeLoading}
            >
              {aptitudeLoading ? 'Starting...' : 'Start a new assessment'}
            </button>
          </div>
        ) : (
          <div className="aptitude-exam-layout">
            <div className="aptitude-question-panel">
              {currentQuestion && (
                <article
                  className="aptitude-question-card aptitude-current-question"
                  key={currentQuestion.question_id}
                >
                  <div className="aptitude-question-top">
                    <span>
                      QUESTION {currentIndex + 1} OF {totalQuestions}
                    </span>
                    <span className="aptitude-question-category">
                      {currentQuestion.aptitude_category}
                    </span>
                  </div>

                  <div className="aptitude-question-heading">
                    <span className="aptitude-question-number">
                      {String(currentIndex + 1).padStart(2, '0')}
                    </span>
                    <div>
                      <span className="aptitude-question-overline">
                        THINK CAREFULLY
                      </span>
                      <h3>{currentQuestion.question_text}</h3>
                    </div>
                  </div>

                  <div className="aptitude-options">
                    {(['A', 'B', 'C', 'D'] as const).map((option) => {
                      const selected =
                        currentQuestion.selected_option === option

                      return (
                        <button
                          type="button"
                          key={option}
                          className={`aptitude-option ${
                            selected ? 'selected' : ''
                          }`}
                          disabled={
                            aptitudeSaving ||
                            aptitudeRemaining <= 0 ||
                            aptitudeSubmitting
                          }
                          onClick={() =>
                            saveAptitudeAnswer(
                              currentQuestion.question_id,
                              option
                            )
                          }
                        >
                          <span className="aptitude-option-letter">
                            {option}
                          </span>
                          <span className="aptitude-option-text">
                            {currentQuestion.options[option]}
                          </span>
                          <span className="aptitude-option-check">
                            {selected ? '✓' : ''}
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  <div className="aptitude-question-footer">
                    {aptitudeSaving ? (
                      <span className="aptitude-saving-label">
                        Saving your answer...
                      </span>
                    ) : currentQuestion.selected_option ? (
                      <span className="aptitude-saved-label">
                        ✓ Answer saved: {currentQuestion.selected_option}
                      </span>
                    ) : (
                      <span className="aptitude-unanswered-label">
                        Select one answer to continue
                      </span>
                    )}
                  </div>
                </article>
              )}

              <div className="aptitude-question-controls">
                <button
                  type="button"
                  className="aptitude-previous-button"
                  disabled={isFirstQuestion || aptitudeSaving}
                  onClick={() =>
                    setCurrentAptitudeQuestion((previous) =>
                      Math.max(0, previous - 1)
                    )
                  }
                >
                  <span>â†</span>
                  Previous
                </button>

                <span className="aptitude-page-indicator">
                  {currentIndex + 1} / {totalQuestions}
                </span>

                <button
                  type="button"
                  className="aptitude-next-button"
                  disabled={isLastQuestion || aptitudeSaving}
                  onClick={() =>
                    setCurrentAptitudeQuestion((previous) =>
                      Math.min(assessment.questions.length - 1, previous + 1)
                    )
                  }
                >
                  Next
                  <span>→</span>
                </button>
              </div>
            </div>

            <aside className="aptitude-exam-sidebar">
              <div className="aptitude-sidebar-heading">
                <div>
                  <span className="eyebrow">QUESTION MAP</span>
                  <h3>Your questions</h3>
                </div>
                <span className="aptitude-question-count">
                  {answeredCount}/{totalQuestions}
                </span>
              </div>

              <p className="aptitude-sidebar-description">
                Select any question number to move directly to it.
              </p>

              <div className="aptitude-question-grid">
                {assessment.questions.map((question, index) => {
                  const isCurrent = index === currentIndex
                  const isAnswered = question.selected_option !== null

                  return (
                    <button
                      type="button"
                      key={question.question_id}
                      className={`aptitude-nav-number ${
                        isCurrent ? 'current' : ''
                      } ${isAnswered ? 'answered' : 'unanswered'}`}
                      aria-label={`Go to question ${index + 1}${
                        isAnswered ? ', answered' : ', unanswered'
                      }`}
                      aria-current={isCurrent ? 'step' : undefined}
                      disabled={aptitudeSaving}
                      onClick={() => setCurrentAptitudeQuestion(index)}
                    >
                      {index + 1}
                    </button>
                  )
                })}
              </div>

              <div className="aptitude-nav-legend">
                <div>
                  <span className="legend-dot legend-answered"></span>
                  Answered
                </div>
                <div>
                  <span className="legend-dot legend-unanswered"></span>
                  Not answered
                </div>
                <div>
                  <span className="legend-dot legend-current"></span>
                  Current
                </div>
              </div>

              <div className="aptitude-sidebar-divider"></div>

              <div className="aptitude-answer-summary">
                <div>
                  <span>Answered</span>
                  <strong>{answeredCount}</strong>
                </div>
                <div>
                  <span>Remaining</span>
                  <strong>{unansweredCount}</strong>
                </div>
              </div>

              <button
                type="button"
                className="aptitude-submit-button"
                onClick={submitAptitudeAssessment}
                disabled={
                  aptitudeSubmitting ||
                  aptitudeSaving ||
                  aptitudeRemaining <= 0 ||
                  answeredCount !== totalQuestions
                }
              >
                {aptitudeSubmitting
                  ? 'Submitting...'
                  : 'Submit assessment'}
                <span>→</span>
              </button>

              {unansweredCount > 0 && (
                <p className="aptitude-submit-hint">
                  Answer all {unansweredCount} remaining question(s) to submit.
                </p>
              )}

              {unansweredCount === 0 && (
                <p className="aptitude-submit-ready">
                  ✓ All questions answered. You can submit your assessment.
                </p>
              )}
            </aside>
          </div>
        )}
      </section>
    )
  }

  /* ---------------- BUSINESS ANALYST EXPERIENCE ---------------- */

  function renderBusinessChallenge() {
  const isMalayalam = false; // Temporarily English-only for demo

    return (
      <>
        <div className="career-demo-card">
          <div className="career-demo-character">
            <div className="career-avatar"><img src="/images/career-guide-avatar.png" alt="NEXT PATH AI career guide" /></div>
            <span className="character-caption">YOUR BUSINESS ANALYST</span>
          </div>

          <div className="career-demo-info">
            <span className="career-tag">FEATURED CAREER DEMO</span>
            <h3>Meet your Business Analyst colleague</h3>
            <p>
              Investigate sales data, identify business problems and
              recommend a solution in this interactive challenge.
            </p>

            <div className="career-demo-details">
              <span>📊 Data analysis</span>
              <span>🧠 Problem solving</span>
              <span>💡 Decision making</span>
            </div>

            <button
              type="button"
              className="career-start-button"
              onClick={() => setCareerDemoOpen(!careerDemoOpen)}
            >
              {careerDemoOpen ? 'Close experience' : 'Start career experience'}
              <span>→</span>
            </button>
          </div>
        </div>

        {careerDemoOpen && (
          <div className="business-challenge">
            <div className="challenge-topbar">
              <div>
                <span className="eyebrow">BUSINESS ANALYST SIMULATION</span>
                <h3>
                  {isMalayalam
                    ? 'à´¨à´¿à´™àµà´™à´³àµà´Ÿàµ† à´†à´¦àµà´¯ à´¬à´¿à´¸à´¿à´¨à´¸àµ à´šà´²à´žàµà´šàµ'
                    : 'Your first business challenge'}
                </h3>
              </div>


            </div>

            <div className="analyst-introduction">
              <div className="small-character"><img src="/images/career-guide-avatar.png" alt="Career guide" /></div>
              <div>
                <strong>
                  {isMalayalam
                    ? `\u0d39\u0d3e\u0d2f\u0d4d ${student?.full_name}! \u0d1e\u0d3e\u0d7b \u0d28\u0d3f\u0d19\u0d4d\u0d19\u0d33\u0d41\u0d1f\u0d46 \u0d2c\u0d3f\u0d38\u0d3f\u0d28\u0d38\u0d4d \u0d05\u0d28\u0d32\u0d3f\u0d38\u0d4d\u0d31\u0d4d\u0d31\u0d4d \u0d38\u0d39\u0d2a\u0d4d\u0d30\u0d35\u0d7c\u0d24\u0d4d\u0d24\u0d15\u0d2f\u0d3e\u0d23\u0d4d.`
                    : `Hi ${student?.full_name}! I'm your Business Analyst colleague.`}
                </strong>
                <p>
                  {isMalayalam
                    ? 'à´’à´°àµ à´•à´®àµà´ªà´¨à´¿à´¯àµà´Ÿàµ† à´µà´¿àµ½à´ªàµà´ªà´¨ à´¡à´¾à´±àµà´± à´ªà´°à´¿à´¶àµ‹à´§à´¿à´šàµà´šàµ à´’à´°àµ à´¬à´¿à´¸à´¿à´¨à´¸àµ à´¤àµ€à´°àµà´®à´¾à´¨à´®àµ†à´Ÿàµà´•àµà´•à´¾àµ» à´Žà´¨àµà´¨àµ† à´¸à´¹à´¾à´¯à´¿à´•àµà´•à´¾à´®àµ‹?'
                    : 'A company wants to understand its product sales. Can you investigate the data and help the team make a decision?'}
                </p>
              </div>
            </div>

            <div className="challenge-brief">
              <h4>{isMalayalam ? '📋 à´¬à´¿à´¸à´¿à´¨à´¸àµ à´ªàµà´°à´¶àµà´¨à´‚' : '📋 Business problem'}</h4>
              <p>
                {isMalayalam
                  ? 'à´’à´°àµ à´±àµ€à´Ÿàµà´Ÿàµ†à´¯à´¿àµ½ à´•à´®àµà´ªà´¨à´¿ à´®àµ‚à´¨àµà´¨àµ à´‰àµ½à´ªàµà´ªà´¨àµà´¨à´™àµà´™àµ¾ à´µà´¿àµ½à´•àµà´•àµà´¨àµà´¨àµ. à´…à´Ÿàµà´¤àµà´¤ à´®à´¾à´¸à´¤àµà´¤àµ† à´®à´¾àµ¼à´•àµà´•à´±àµà´±à´¿à´‚à´—àµ à´¬à´œà´±àµà´±àµ à´Žà´™àµà´™à´¨àµ† à´µà´¿à´¨à´¿à´¯àµ‹à´—à´¿à´•àµà´•à´£à´®àµ†à´¨àµà´¨àµ à´•à´®àµà´ªà´¨à´¿ à´¤àµ€à´°àµà´®à´¾à´¨à´¿à´•àµà´•à´£à´‚.'
                  : 'A retail company sells three products. The manager wants to decide which product deserves more attention in next month’s marketing campaign.'}
              </p>
            </div>

            <h4 className="sales-table-heading">
              {isMalayalam ? '📊 à´µà´¿àµ½à´ªàµà´ªà´¨ à´¡à´¾à´±àµà´±' : '📊 Sales data'}
            </h4>

            <div className="sales-table-wrap">
              <table className="sales-table">
                <thead>
                  <tr>
                    <th>{isMalayalam ? 'à´‰àµ½à´ªàµà´ªà´¨àµà´¨à´‚' : 'Product'}</th>
                    <th>{isMalayalam ? 'à´µà´¿à´±àµà´± à´¯àµ‚à´£à´¿à´±àµà´±àµà´•àµ¾' : 'Units sold'}</th>
                    <th>{isMalayalam ? 'à´’à´°àµ à´¯àµ‚à´£à´¿à´±àµà´±à´¿à´¨àµà´±àµ† വില' : 'Price per unit'}</th>
                    <th>{isMalayalam ? 'ആകെ à´µà´°àµà´®à´¾à´¨à´‚' : 'Total revenue'}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Product A</td>
                    <td>120</td>
                    <td>₹500</td>
                    <td>₹60,000</td>
                  </tr>
                  <tr>
                    <td>Product B</td>
                    <td>90</td>
                    <td>₹800</td>
                    <td>₹72,000</td>
                  </tr>
                  <tr>
                    <td>Product C</td>
                    <td>200</td>
                    <td>₹250</td>
                    <td>₹50,000</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <form className="business-answer-form" onSubmit={handleBusinessSubmit}>
              <label htmlFor="business-answer">
                {isMalayalam ? 'à´¨à´¿à´™àµà´™à´³àµà´Ÿàµ† വിശകലനം' : 'Your analysis'}
              </label>

              <p>
                {isMalayalam
                  ? 'à´à´¤àµ à´‰àµ½à´ªàµà´ªà´¨àµà´¨à´®à´¾à´£àµ à´à´±àµà´±à´µàµà´‚ à´•àµ‚à´Ÿàµà´¤àµ½ à´µà´°àµà´®à´¾à´¨à´‚ à´¨àµ½à´•à´¿à´¯à´¤àµ? à´…à´Ÿàµà´¤àµà´¤ à´®à´¾àµ¼à´•àµà´•à´±àµà´±à´¿à´‚à´—àµ à´•àµà´¯à´¾à´®àµà´ªàµ†à´¯àµâ€Œà´¨à´¿àµ½ à´¨à´¿à´™àµà´™àµ¾ à´Žà´¨àµà´¤àµ à´¨à´¿àµ¼à´¦àµà´¦àµ‡à´¶à´¿à´•àµà´•àµà´‚? കാരണം à´µà´¿à´¶à´¦àµ€à´•à´°à´¿à´•àµà´•àµà´•.'
                  : 'Which product generated the highest revenue? What would you recommend for the next marketing campaign, and why?'}
              </p>

              <textarea
                id="business-answer"
                value={businessAnswer}
                onChange={(event) => {
                  setBusinessAnswer(event.target.value)
                  setFeedbackVisible(false)
                }}
                placeholder={
                  isMalayalam
                    ? 'à´¨à´¿à´™àµà´™à´³àµà´Ÿàµ† à´‰à´¤àµà´¤à´°à´‚ ഇവിടെ à´Žà´´àµà´¤àµà´•...'
                    : 'Write your analysis and recommendation here...'
                }
                rows={5}
                required
                minLength={10}
              />

              <button
                type="submit"
                className="career-start-button"
                disabled={businessAnswer.trim().length < 10}
              >
                {isMalayalam ? 'à´Žà´¨àµà´±àµ† à´‰à´¤àµà´¤à´°à´‚ à´ªà´°à´¿à´¶àµ‹à´§à´¿à´•àµà´•àµà´•' : 'Review my answer'}
                <span>→</span>
              </button>
            </form>

            {feedbackVisible && analysisResult && (
              <div className="business-feedback">
                <span className="eyebrow">
                  {isMalayalam ? 'à´¨à´¿à´™àµà´™à´³àµà´Ÿàµ† പഠന à´«àµ€à´¡àµà´¬à´¾à´•àµà´•àµ' : 'YOUR LEARNING FEEDBACK'}
                </span>

                <h4>
                  {isMalayalam
                    ? `à´¨à´¿à´™àµà´™à´³àµà´Ÿàµ† à´¸àµà´•àµ‹àµ¼: ${score} / ${checks.length}`
                    : `Your score: ${score} / ${checks.length}`}
                </h4>

                <p>{isMalayalam ? headline.ml : headline.en}</p>

                {seniorRemark && (
                  <p className="mentor-remark">
                    MENTOR: {isMalayalam ? seniorRemark.ml : seniorRemark.en}
                  </p>
                )}

                <ul className="feedback-checklist">
                  {checks.map((check) => (
                    <li key={check.id}>
                      {check.met ? '✅' : '⬜'}{' '}
                      {isMalayalam ? check.label.ml : check.label.en}
                    </li>
                  ))}
                </ul>

                {issues.length > 0 && (
                  <div className="feedback-issues">
                    <strong>
                      {isMalayalam ? 'à´’à´¨àµà´¨àµà´•àµ‚à´Ÿà´¿ à´šà´¿à´¨àµà´¤à´¿à´•àµà´•àµ‡à´£àµà´Ÿ à´•à´¾à´°àµà´¯à´™àµà´™àµ¾' : 'Points to rethink'}
                    </strong>
                    <ul>
                      {issues.map((issue) => (
                        <li key={issue.id}>
                          NOTE: {isMalayalam ? issue.text.ml : issue.text.en}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <p>
                  {isMalayalam
                    ? 'Product B à´†à´£àµ à´à´±àµà´±à´µàµà´‚ à´•àµ‚à´Ÿàµà´¤àµ½ à´µà´°àµà´®à´¾à´¨à´‚ à´¨àµ‡à´Ÿà´¿à´¯à´¤àµ: ₹72,000. à´•àµ‚à´Ÿàµà´¤àµ½ à´¯àµ‚à´£à´¿à´±àµà´±àµà´•àµ¾ à´µà´¿à´±àµà´± Product C-à´¯àµ†à´•àµà´•à´¾àµ¾ à´µà´°àµà´®à´¾à´¨à´‚ à´•àµ‚à´Ÿàµà´¤à´²à´¾à´£àµ. അതിനാൽ à´’à´°àµ à´…à´¨à´²à´¿à´¸àµà´±àµà´±àµ à´¯àµ‚à´£à´¿à´±àµà´±àµà´•àµ¾ à´®à´¾à´¤àµà´°à´‚ à´¨àµ‹à´•àµà´•à´¾à´¤àµ† à´µà´°àµà´®à´¾à´¨à´‚, ലാഭം, à´®à´¾àµ¼à´•àµà´•à´±àµà´±à´¿à´‚à´—àµ à´šàµ†à´²à´µàµ, à´‰à´ªà´­àµ‹à´•àµà´¤àµƒ à´†à´µà´¶àµà´¯à´‚ à´Žà´¨àµà´¨à´¿à´µà´¯àµà´‚ à´ªà´°à´¿à´¶àµ‹à´§à´¿à´•àµà´•à´£à´‚.'
                    : 'Product B generated the highest revenue at ₹72,000. Product C sold the most units, but its total revenue was lower. A good analyst would also investigate profit margins, marketing costs and customer demand before making a final recommendation.'}
                </p>

                <div className="feedback-skills">
                  <span>Data interpretation</span>
                  <span>Business reasoning</span>
                  <span>Decision making</span>
                </div>

                <p className="feedback-note">
                  {isMalayalam
                    ? 'ഈ à´¸àµà´•àµ‹àµ¼ ലളിതമായ à´¨à´¿à´¯à´®à´¾à´§à´¿à´·àµà´ à´¿à´¤ പരിശോധനയിലൂടെ à´•à´£à´•àµà´•à´¾à´•àµà´•à´¿à´¯à´¤à´¾à´£àµ. à´‡à´¤àµ AI à´µà´¿à´²à´¯à´¿à´°àµà´¤àµà´¤à´²àµ‹ തൊഴിൽ à´¯àµ‹à´—àµà´¯à´¤à´¯àµà´Ÿàµ† പരിശോധനയോ à´…à´²àµà´².'
                    : 'This score comes from simple rule-based checks for learning purposes. It is not an AI evaluation or a validated assessment of job suitability.'}
                </p>

                <button
                  type="button"
                  className="career-start-button"
                  onClick={resetBusinessChallenge}
                >
                  {isMalayalam ? 'à´µàµ€à´£àµà´Ÿàµà´‚ à´¶àµà´°à´®à´¿à´•àµà´•à´¾à´‚' : 'Give it another go'}
                  <span>↻</span>
                </button>
              </div>
            )}
          </div>
        )}
      </>
    )
  }

  /* ---------------- PAGE ROUTING ---------------- */

  function renderPage() {
    switch (activePage) {
      case 'home':
        return (
          <>
            <section className="guide-section">
              <div className="guide-content">
                <span className="eyebrow">YOUR PERSONAL CAREER GUIDE</span>
                <h2>Welcome to your next chapter, {student?.full_name}!</h2>
                <p>
                  Big decisions become easier when you understand yourself.
                  Let's explore your interests, skills and possibilities
                  one step at a time.
                </p>
                <span className="guide-status">
                  Your career guide is ready
                </span>
              </div>

              <div className="guide-character-placeholder">
                <img src="/images/career-guide-avatar.png" alt="NEXT PATH AI career guide" />
                <p>Your career guide</p>
              </div>
            </section>

            <section className="dashboard-welcome-grid">
              <article className="dashboard-feature-card">
                <span className="feature-icon">♡</span>
                <h3>Know what interests you</h3>
                <p>
                  Explore the subjects and activities that naturally
                  catch your attention.
                </p>
                <button onClick={() => setActivePage('interests')} type="button">
                  Explore interests →
                </button>
              </article>

              <article className="dashboard-feature-card">
                <span className="feature-icon">◎</span>
                <h3>Discover your reasoning abilities</h3>
                <p>
                  Take the aptitude assessment to explore your reasoning
                  performance across different categories.
                </p>
                <button onClick={() => setActivePage('aptitude')} type="button">
                  Take aptitude test →
                </button>
              </article>

              <article className="dashboard-feature-card">
                <span className="feature-icon">✧</span>
                <h3>Discover your strengths</h3>
                <p>
                  Understand the skills you already have and the ones
                  you can develop.
                </p>
                <button onClick={() => setActivePage('skills')} type="button">
                  Explore skills →
                </button>
              </article>

              <article className="dashboard-feature-card">
                <span className="feature-icon">▣</span>
                <h3>Try a career for real</h3>
                <p>
                  Step into practical career scenarios and see how
                  professionals solve problems.
                </p>
                <button onClick={() => setActivePage('simulator')} type="button">
                  Enter simulator →
                </button>
              </article>
            </section>

            <section className="dashboard-next-step">
              <div>
                <span className="eyebrow">A GOOD PLACE TO START</span>
                <h2>Your journey doesn't need to be figured out today.</h2>
                <p>
                  Start with your interests. We'll build from there as
                  you explore your abilities and career options.
                </p>
              </div>
              <button
                className="career-start-button"
                type="button"
                onClick={() => setActivePage('interests')}
              >
                Start exploring <span>→</span>
              </button>
            </section>
          </>
        )

      case 'interests':
        return renderInterestAssessment()

      case 'aptitude':
        return renderAptitudeAssessment()

      case 'skills':
        return (
          <section className="dashboard-workspace">
            <span className="eyebrow">UNDERSTAND YOUR ABILITIES</span>
            <h2>Skill Gap Detector</h2>
            <p>
              Find out which abilities are relevant to different career
              paths and where you could grow.
            </p>

            <div className="workspace-placeholder">
              <span>✧</span>
              <h3>Your skill map is waiting to be built</h3>
              <p>
                This section will connect aptitude results, career skill
                requirements and learning suggestions. It will distinguish
                assessed skills from skills that still need evidence.
              </p>
              <span className="coming-soon-label">ASSESSMENT MODULE NOT CONNECTED YET</span>
            </div>
          </section>
        )

      case 'simulator':
        return (
          <section className="career-lab-section">
            <div className="career-lab-heading">
              <span className="eyebrow">LEARN BY EXPERIENCING</span>
              <h2>Career Experience Lab</h2>
              <p>
                Don't just read about a profession. Experience the kind
                of work people do in that career.
              </p>
            </div>
            {renderBusinessChallenge()}
          </section>
        )

      case 'recommendations':
        return renderRecommendationsPage()
      case 'catalogue':
        return renderCourseCatalogue()
      case 'dashboard':
        return (
          <section className="dashboard-workspace">
            <span className="eyebrow">YOUR PERSONAL SPACE</span>
            <h2>My Dashboard</h2>
            <p>A quick look at your account and career exploration journey.</p>

            <div className="profile-summary-card">
              <div className="profile-avatar">👤</div>
              <div>
                <h3>{student?.full_name}</h3>
                <p>{student?.email}</p>
                <span>Student ID: {student?.student_id}</span>
              </div>
            </div>

            <div className="dashboard-welcome-grid">
              <article className="dashboard-feature-card">
                <span className="feature-icon">♡</span>
                <h3>Interest analysis</h3>
                <p>
                  {interestResult
                    ? `${interestResult.overall_interest_score.toFixed(1)}% completed`
                    : interestAssessment?.interest_completed
                      ? `${interestAssessment.interest_score ?? 0}% completed`
                      : interestAssessment
                        ? `${interestAssessment.answered_questions}/${interestAssessment.total_questions} answered`
                        : 'Not completed yet'}
                </p>
                <button
                  type="button"
                  onClick={() => setActivePage('interests')}
                >
                  Open interest analysis →
                </button>
              </article>

              <article className="dashboard-feature-card">
                <span className="feature-icon">◎</span>
                <h3>Aptitude assessment</h3>
                <p>
                  {aptitudeResult
                    ? `${aptitudeResult.overall_aptitude_score}% completed`
                    : 'Not completed yet'}
                </p>
              </article>

              <article className="dashboard-feature-card">
                <span className="feature-icon">✧</span>
                <h3>Skill gap analysis</h3>
                <p>Not completed yet</p>
              </article>
              <article className="dashboard-feature-card">
                <span className="feature-icon">▣</span>
                <h3>Career experiences</h3>
                <p>Business Analyst demo available</p>
              </article>
            </div>
          </section>
        )

      default:
        return null
    }
  }

  /* ---------------- APPLICATION LAYOUT ---------------- */

  return (
    <div className="app-container">
      {authInitializing ? (
        <main className="auth-initializing">
          <div className="auth-initializing-card">
            <div className="brand-icon">N</div>
            <h2>NEXT PATH AI</h2>
            <p>Checking your secure student session...</p>
          </div>
        </main>
      ) : !student ? (
        <>
          <header className="topbar">
            <div className="brand">
              <div className="brand-icon">N</div>
              <div>
                <h1>NEXT PATH AI</h1>
                <p>YOUR FUTURE. YOUR PATH.</p>
              </div>
            </div>
            <span className="header-label">KERALA CAREER GUIDANCE</span>
          </header>

          <main className="main-content">
            <section className="welcome-section">
              <span className="eyebrow">DISCOVER YOUR FUTURE</span>
              <h2>Find the course that fits you.</h2>
              <p>
                Explore education possibilities and take your first step
                towards a future that feels right for you.
              </p>
            </section>

            <section className="auth-section">
              <div className="login-panel">
                <div>
                  <span className="eyebrow">STUDENT ACCESS</span>
                  <h2>
                    {authMode === 'login'
                      ? 'Continue your journey'
                      : 'Create your student account'}
                  </h2>
                  <p>
                    {authMode === 'login'
                      ? 'Log in to access your personalised career guidance.'
                      : 'Register to create your own private student workspace.'}
                  </p>
                </div>

                <form
                  onSubmit={authMode === 'login' ? handleLogin : handleRegister}
                  className="login-form"
                >
                  {authMode === 'register' && (
                    <input
                      type="text"
                      placeholder="Your full name"
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      minLength={2}
                      maxLength={150}
                      autoComplete="name"
                      required
                    />

                  )}
<input
  type="text"
  placeholder="Invitation code"
  value={invitationCode}
  onChange={(event) => setInvitationCode(event.target.value)}
  minLength={16}
  maxLength={128}
  autoComplete="off"
  required
/>
                  <input
                    type="email"
                    placeholder="Your email address"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="email"
                    required
                  />

                  <input
                    type="password"
                    placeholder="Your password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={authMode === 'register' ? 8 : undefined}
                    maxLength={128}
                    autoComplete={
                      authMode === 'login' ? 'current-password' : 'new-password'
                    }
                    required
                  />

                  <button type="submit" disabled={authLoading}>
                    {authLoading
                      ? 'Please wait...'
                      : authMode === 'login'
                        ? 'Sign in'
                        : 'Create account'}
                  </button>
                </form>

                <button
                  type="button"
                  className="auth-switch-button"
                  onClick={() => {
                    setAuthMode(
                      authMode === 'login' ? 'register' : 'login'
                    )
                    setAuthError('')
                    setAuthSuccess('')
                    setPassword('')
                  }}
                  disabled={authLoading}
                >
                  {authMode === 'login'
                    ? "Don't have an account? Create one"
                    : 'Already have an account? Sign in'}
                </button>

                {authError && (
                  <div className="error-message" role="alert">
                    <strong>
                      {authMode === 'register'
                        ? 'Registration unsuccessful'
                        : 'Login unsuccessful'}
                    </strong>
                    <p>{authError}</p>
                  </div>
                )}

                {authSuccess && (
                  <div className="auth-success-message" role="status">
                    <p>{authSuccess}</p>
                  </div>
                )}
              </div>
            </section>
          </main>

          <footer className="footer">
            <strong>NEXT PATH AI</strong>
            <span>Helping students make informed education choices.</span>
          </footer>
        </>
      ) : (
        <div className="dashboard-layout">
          <aside className="dashboard-sidebar">
            <div className="sidebar-brand">
              <div className="brand-icon">N</div>
              <div>
                <h1>NEXT PATH AI</h1>
                <p>YOUR FUTURE. YOUR PATH.</p>
              </div>
            </div>

            <div className="sidebar-section-label">YOUR WORKSPACE</div>

            <nav className="sidebar-navigation">
              {navigation.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`sidebar-nav-item ${activePage === item.id ? 'active' : ''}`}
                  onClick={() => setActivePage(item.id)}
                >
                  <span className="sidebar-nav-icon">{item.icon}</span>
                  <span className="sidebar-nav-text">
                    <strong>{item.label}</strong>
                    <small>{item.description}</small>
                  </span>
                </button>
              ))}
            </nav>

            <div className="sidebar-bottom">
              <div className="sidebar-user">
                <div className="sidebar-user-avatar">👤</div>
                <div>
                  <strong>{student.full_name}</strong>
                  <span>Student account</span>
                </div>
              </div>

              <button
                type="button"
                className="sidebar-logout"
                onClick={handleLogout}
              >
                ↪ Log out
              </button>
            </div>
          </aside>

          <main className="dashboard-main">
            <header className="dashboard-topbar">
              <div>
                <span className="dashboard-breadcrumb">MY WORKSPACE</span>
                <h2>{currentPage?.label ?? 'Home'}</h2>
              </div>

              <div className="dashboard-topbar-right">
                <span className="header-label">KERALA CAREER GUIDANCE</span>
                <div className="topbar-user-avatar">👤</div>
              </div>
            </header>

            <div className="dashboard-page-content">
              {renderPage()}
            </div>

            <footer className="footer dashboard-footer">
              <strong>NEXT PATH AI</strong>
              <span>Helping students make informed education choices.</span>
            </footer>
          </main>
        </div>
      )}
    </div>
  )
}

export default App
