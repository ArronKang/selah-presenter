let lang: 'ko' | 'en' = 'ko'
export const setLang = (l: 'ko' | 'en') => { lang = l }
export const getLang = () => lang
/** 화면 문구: L('한국어', 'English') */
export const L = (ko: string, en: string) => (lang === 'ko' ? ko : en)
