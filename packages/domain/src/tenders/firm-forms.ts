/**
 * Legal forms a bank prints before or after a firm's name, as folded tokens
 * (see `firmName`). Dropping them is what joins "LLC ENCON", "ENCON LLC" and
 * "ENCON"; where they exist is what keeps "Alstom Grid GmbH" and "Alstom Grid
 * SAS" apart even when one of them comes without a country.
 *
 * Each form lists the jurisdictions that have it (ISO country codes, "cis"
 * for the post-Soviet forms, which filings switch between: ZAO became AO in
 * 2014, "OOO" is "LLC"). English forms (LLC, Ltd, JSC, Company…) list none:
 * banks and bidders translate every local form into them, so "LLC" says
 * nothing about where a firm is registered.
 */
export interface LegalForm {
  /** Folded tokens, in order. */
  readonly tokens: readonly string[];
  /** Where the form exists; empty for English forms any registry is translated into. */
  readonly where: readonly string[];
  /** Whether filings print it before the name ("LLC ENCON", "ООО «…»"). */
  readonly leading: boolean;
}

function form(text: string, where: string, leading = false): LegalForm {
  return { tokens: text.split(' '), where: where === '' ? [] : where.split(' '), leading };
}

const SA = 'fr be ch lu es pt ro gr pl ma tn sn ar br cl co mx pe uy';

/*
 * Left out on purpose: "KG" (in Kyrgyz names it is the country, "PROGRESS
 * KG"), "JV" and "SP" (a joint venture is not its lead firm), "SC" and
 * "Group" (part of a name as often as a form).
 */
const FORMS: readonly LegalForm[] = [
  form('limited liability company', '', true),
  form('limited liability partnership', '', true),
  form('closed joint stock company', '', true),
  form('open joint stock company', '', true),
  form('public joint stock company', '', true),
  form('joint stock company', '', true),
  form('obshchestvo s ogranichennoy otvetstvennostyu', 'cis', true),
  form('masuliyati cheklangan jamiyat', 'cis', true),
  form('mas uliyati cheklangan jamiyat', 'cis', true),
  form('public limited company', ''),
  form('private limited company', 'in pk lk bd'),
  form('private limited', 'in pk lk bd'),
  form('company limited', ''),
  form('limited company', ''),
  form('llc', '', true),
  form('llp', '', true),
  form('ltd', '', true),
  form('jsc', '', true),
  form('ojsc', '', true),
  form('cjsc', '', true),
  form('pjsc', '', true),
  form('limited', ''),
  form('coltd', ''),
  form('company', ''),
  form('co', ''),
  form('inc', ''),
  form('incorporated', ''),
  form('corporation', ''),
  form('corp', ''),
  form('plc', ''),
  form('lp', ''),
  form('ooo', 'cis', true),
  form('000', 'cis', true),
  form('osoo', 'cis', true),
  form('too', 'cis', true),
  form('tov', 'cis', true),
  form('oao', 'cis', true),
  form('zao', 'cis', true),
  form('pao', 'cis', true),
  form('ao', 'cis', true),
  form('chp', 'cis', true),
  form('ip', 'cis', true),
  form('ie', 'cis', true),
  form('pe', 'cis', true),
  form('po', 'cis', true),
  form('mchj', 'cis', true),
  form('mchzh', 'cis', true),
  form('xk', 'cis', true),
  form('gmbh', 'de at ch li'),
  form('ag', 'de at ch li'),
  form('sas', 'fr'),
  form('sarl', 'fr lu ch ma tn sn'),
  form('sa', SA),
  form('spa', 'it'),
  form('srl', 'it ro md', true),
  form('bv', 'nl be'),
  form('nv', 'nl be'),
  form('a s', 'dk no cz sk tr ee'),
  form('as', 'dk no cz sk tr ee'),
  form('ab', 'se lt'),
  form('oy', 'fi'),
  form('aps', 'dk'),
  form('anonim sirketi', 'tr'),
  form('limited sirketi', 'tr'),
  form('ltd sti', 'tr'),
  form('sti', 'tr'),
  form('doo', 'rs hr si ba me mk'),
  form('dd', 'rs hr si ba me mk'),
  form('ad', 'bg rs mk'),
  form('eood', 'bg'),
  form('ood', 'bg'),
  form('shpk', 'al xk'),
  form('uab', 'lt'),
  form('sia', 'lv'),
  form('sro', 'cz sk'),
  form('kft', 'hu'),
  form('zrt', 'hu'),
  form('sp z oo', 'pl'),
  form('pvt', 'in pk lk bd'),
  form('pty', 'au za'),
];

/** The forms with their tokens passed through `fold` (the name's own letter fold), longest first. */
export function legalForms(fold: (token: string) => string): readonly LegalForm[] {
  return FORMS.map((entry) => ({ ...entry, tokens: entry.tokens.map(fold) })).sort(
    (left, right) => right.tokens.length - left.tokens.length,
  );
}
