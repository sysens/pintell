import { z } from 'zod';

import { type DomNode, type HtmlDocument, attr, linesOf, textOf } from '../html/dom.js';
import { collapseWhitespace } from '../shared/text.js';
import { indexedRows, isTicked } from './oa-fields.js';

const agencySchema = z.object({ name: z.string(), country: z.string(), role: z.string() });
const historySchema = z.object({
  type: z.string(),
  published: z.string(),
  duration: z.string(),
  deadline: z.string(),
});

/**
 * The fields of one CSRN's Profile tab. The schema doubles as the JSON shape
 * kept in the raw payload.
 */
export const csrnDetailSchema = z.object({
  consultantType: z.string(),
  selectionMethod: z.string(),
  consultantSource: z.string(),
  proposalType: z.string(),
  selectionTitle: z.string(),
  packageNo: z.string(),
  packageName: z.string(),
  totalInputs: z.string(),
  engagementDuration: z.string(),
  engagementUnit: z.string(),
  budgetCurrency: z.string(),
  budgetAmount: z.string(),
  /** `estimated`, `maximum`, or blank when neither box is ticked. */
  budgetType: z.enum(['estimated', 'maximum', '']),
  approvalNo: z.string(),
  approvalDate: z.string(),
  commencementDate: z.string(),
  contractType: z.string(),
  openToNonMemberCountries: z.boolean().nullable(),
  officerName: z.string(),
  officerDesignation: z.string(),
  officerOrganization: z.string(),
  officerEmail: z.string(),
  inquiriesName: z.string(),
  inquiriesDesignation: z.string(),
  inquiriesOrganization: z.string(),
  inquiriesEmail: z.string(),
  statusNote: z.string(),
  countryOfAssignment: z.array(z.string()),
  countryOfEligibility: z.array(z.string()),
  contractExtensionNote: z.array(z.string()),
  agencies: z.array(agencySchema),
  history: z.array(historySchema),
  profileText: z.string(),
});
export type CsrnDetail = z.infer<typeof csrnDetailSchema>;
export type CsrnAgency = z.infer<typeof agencySchema>;

type TextField = {
  [Field in keyof CsrnDetail]: CsrnDetail[Field] extends string ? Field : never;
}[keyof CsrnDetail];

/**
 * Detail fields by the element id OA Framework gives them. Ids rather than
 * label text keep this stable: labels are localisable prose in nested layout
 * tables, ids are the view object's own attribute names.
 */
const TEXT_FIELDS: Readonly<Record<Exclude<TextField, 'budgetType' | 'profileText'>, string>> = {
  consultantType: 'mcConsultantType',
  selectionMethod: 'mstSelectionMethod',
  consultantSource: 'mcConsultantSource',
  proposalType: 'mstProposalType',
  selectionTitle: 'TitleLink',
  packageNo: 'mtiPackageNo',
  packageName: 'mtiPackageName',
  totalInputs: 'mstTotalInputs',
  engagementDuration: 'mstProfileDuration',
  engagementUnit: 'mcProfileDurationUnit',
  budgetCurrency: 'ftBudgetCurrency',
  budgetAmount: 'mstBudgetAmount',
  approvalNo: 'mstApprovalNo',
  approvalDate: 'mstApprovalDate',
  commencementDate: 'mstEstCommencementDate',
  contractType: 'mcbContractType',
  officerName: 'mstProjOfficer',
  officerDesignation: 'mstProjOfficerDesignation',
  officerOrganization: 'mstProjOfficerOrg',
  officerEmail: 'mstProjOfficerEmail',
  inquiriesName: 'ContactName',
  inquiriesDesignation: 'mstContactInfoDesig',
  inquiriesOrganization: 'mstContactInfoOrg',
  inquiriesEmail: 'mstContactInfoEmail',
  statusNote: 'ftStatusDesc',
};

/**
 * The same fields on a Framework Agreement profile: the page laid out for an
 * empanelment, with consultant type and source under `…Fa` ids (package,
 * budget and method are simply absent). Without these, every framework notice
 * failed the identity check — 4 of 212 on the day it was found.
 */
const FALLBACK_FIELDS: Readonly<Partial<Record<keyof typeof TEXT_FIELDS, string>>> = {
  consultantType: 'mcConsultantTypeFa',
  consultantSource: 'mcConsultantSourceFa',
};

/** The whole profile section: selection profile, contact, agencies, publication history. */
const PROFILE_CONTAINER = 'stlProfile';

/**
 * The tab strip inside it ("Profile | Terms of Reference | Cost Estimate | …").
 * Not cosmetic: left in, it put "Terms of Reference" into every body and made
 * every one of 193 notices look like it references a ToR, including those that
 * attach none.
 */
const TAB_LINK_PREFIX = 'lnk_';

/**
 * Parses one CSRN profile page, or returns null when the page is not one.
 *
 * The identity check is the consultant-type element: present on every profile
 * page (under its framework id on a framework profile) and on no other page.
 * An expired form state comes back as the search page with status 200, and is
 * caught here instead of being mapped into an empty notice over a real one.
 */
export function parseCsrnDetail(page: HtmlDocument): CsrnDetail | null {
  const typeElement = page.byId(TEXT_FIELDS.consultantType) ?? page.byId('mcConsultantTypeFa');
  if (typeElement === undefined) {
    return null;
  }
  const text = (field: keyof typeof TEXT_FIELDS): string => {
    const fallback = FALLBACK_FIELDS[field];
    const node =
      page.byId(TEXT_FIELDS[field]) ?? (fallback === undefined ? undefined : page.byId(fallback));
    return textOf(node);
  };
  const { $ } = page;
  return {
    consultantType: text('consultantType'),
    selectionMethod: text('selectionMethod'),
    consultantSource: text('consultantSource'),
    proposalType: text('proposalType'),
    selectionTitle: text('selectionTitle'),
    packageNo: text('packageNo'),
    packageName: text('packageName'),
    totalInputs: text('totalInputs'),
    engagementDuration: text('engagementDuration'),
    engagementUnit: text('engagementUnit'),
    budgetCurrency: text('budgetCurrency'),
    budgetAmount: text('budgetAmount'),
    approvalNo: text('approvalNo'),
    approvalDate: text('approvalDate'),
    commencementDate: text('commencementDate'),
    contractType: text('contractType'),
    officerName: text('officerName'),
    officerDesignation: text('officerDesignation'),
    officerOrganization: text('officerOrganization'),
    officerEmail: text('officerEmail'),
    inquiriesName: text('inquiriesName'),
    inquiriesDesignation: text('inquiriesDesignation'),
    inquiriesOrganization: text('inquiriesOrganization'),
    inquiriesEmail: text('inquiriesEmail'),
    statusNote: text('statusNote'),
    budgetType: budgetType(page),
    openToNonMemberCountries: yesNo(page, 'AllowNonAdbMemberY', 'AllowNonAdbMemberN'),
    countryOfAssignment: countryList(page.byId('mstCtryOfAssignAll__xc_')),
    countryOfEligibility: countryList(page.byId('mstCtryOfEligAll__xc_')),
    // Prose in the same kind of container: split by line only, since a
    // semicolon here is punctuation in a sentence, not a separator.
    contractExtensionNote: linesOf(page.byId('mtiPossibleContractExtensionText1__xc_')),
    agencies: indexedRows(page, 'atAgency:mstAgencyName', 20, (index) => ({
      name: textOf(page.byId(`atAgency:mstAgencyName:${index}`)),
      country: textOf(page.byId(`atAgency:mstCountry:${index}`)),
      role: textOf(page.byId(`atAgency:mstAgencyRole:${index}`)),
    })),
    history: indexedRows(page, 'atHistory:mcHistType', 40, (index) => ({
      type: textOf(page.byId(`atHistory:mcHistType:${index}`)),
      published: textOf(page.byId(`atHistory:mstPublishDate:${index}`)),
      duration: textOf(page.byId(`atHistory:mstDuration:${index}`)),
      deadline: textOf(page.byId(`atHistory:mstDeadline:${index}`)),
    })),
    // The section's text as a reader sees it, not its HTML: the markup is ~58 kB
    // of layout tables per notice with no structure left unread above, the
    // text the ~2.7 kB a reader actually sees.
    profileText: linesOf(page.byId(PROFILE_CONTAINER), {
      skip: (node) => (attr($, node, 'id') ?? '').startsWith(TAB_LINK_PREFIX),
    }).join('\n'),
  };
}

function budgetType(page: HtmlDocument): CsrnDetail['budgetType'] {
  if (isTicked(page, 'ProfileMaximum') === true) {
    return 'maximum';
  }
  return isTicked(page, 'ProfileEstimated') === true ? 'estimated' : '';
}

/** A Yes/No radio pair: true, false, or null when neither is ticked or both are absent. */
function yesNo(page: HtmlDocument, yesId: string, noId: string): boolean | null {
  if (isTicked(page, yesId) === true) {
    return true;
  }
  return isTicked(page, noId) === true ? false : null;
}

/**
 * A country list, however the page separated it. The CMS uses both newlines
 * and `"Armenia; Georgia; Regional"`; reading only newlines left 23 of 221
 * notices with a compound string that matched no country filter, hiding four
 * focus-region notices from the feed.
 */
function countryList(node: DomNode | undefined): string[] {
  return linesOf(node)
    .flatMap((line) => line.split(';'))
    .map(collapseWhitespace)
    .filter((name) => name !== '');
}
