import type { LocalizedName } from './types.js';

const seat = (slug: string, en: string, uz: string, ru: string) => {
  const name: LocalizedName = { en, uz, ru };
  return { slug, name };
};

/**
 * The safeguard, finance, legal, institutional, digital and panel roles of the
 * business's 86-role key-expert list (2026-11), in the list's order. A role an
 * earlier seat already names (gender audit, bank-side procurement) has no second seat.
 */
export const ADVISORY_ROLE_SEATS: readonly { slug: string; name: LocalizedName }[] = [
  seat(
    'resettlement-land-acquisition-specialist',
    'Resettlement / Land Acquisition Specialist',
    'Ko‘chirish / Yer ajratish mutaxassisi',
    'Специалист по переселению / изъятию земель',
  ),
  seat(
    'gbv-sea-sh-specialist',
    'GBV / SEA-SH Specialist',
    'Gender asosidagi zo‘ravonlik (GBV / SEA-SH) mutaxassisi',
    'Специалист по гендерному насилию (GBV / SEA-SH)',
  ),
  seat(
    'indigenous-peoples-specialist',
    'Indigenous Peoples Specialist',
    'Tub xalqlar masalalari mutaxassisi',
    'Специалист по вопросам коренных народов',
  ),
  seat(
    'community-development-stakeholder-engagement-specialist',
    'Community Development / Stakeholder Engagement Specialist',
    'Jamoalarni rivojlantirish / Manfaatdor tomonlar bilan ishlash mutaxassisi',
    'Специалист по развитию сообществ / взаимодействию с заинтересованными сторонами',
  ),
  seat(
    'disaster-risk-reduction-specialist',
    'Disaster Risk Reduction Specialist',
    'Tabiiy ofatlar xavfini kamaytirish mutaxassisi',
    'Специалист по снижению риска бедствий',
  ),
  seat('economist', 'Economist', 'Iqtisodchi', 'Экономист'),
  seat(
    'financial-management-specialist',
    'Financial Management Specialist',
    'Moliyaviy boshqaruv mutaxassisi',
    'Специалист по финансовому управлению',
  ),
  seat('banking-expert', 'Banking Expert', 'Bank ishi eksperti', 'Эксперт по банковскому делу'),
  seat(
    'institutional-development-specialist',
    'Institutional Development Specialist',
    'Institutsional rivojlanish mutaxassisi',
    'Специалист по институциональному развитию',
  ),
  seat(
    'public-financial-management-specialist',
    'Public Financial Management (PFM) Specialist',
    'Davlat moliyasini boshqarish (PFM) mutaxassisi',
    'Специалист по управлению государственными финансами (PFM)',
  ),
  seat(
    'ppp-transaction-advisory-specialist',
    'PPP / Transaction Advisory Specialist',
    'DXSh / Bitimlar bo‘yicha maslahatchi',
    'Специалист по ГЧП / сопровождению сделок',
  ),
  seat('legal-advisor', 'Legal Advisor', 'Huquqiy maslahatchi', 'Юридический консультант'),
  seat(
    'monitoring-evaluation-specialist',
    'Monitoring & Evaluation (M&E) Specialist',
    'Monitoring va baholash (M&E) mutaxassisi',
    'Специалист по мониторингу и оценке (M&E)',
  ),
  seat(
    'development-project-planning-expert',
    'Development Project Planning Expert',
    'Rivojlanish loyihalarini rejalashtirish eksperti',
    'Эксперт по планированию проектов развития',
  ),
  seat(
    'communication-specialist',
    'Communication Specialist',
    'Kommunikatsiya mutaxassisi',
    'Специалист по коммуникациям',
  ),
  seat(
    'capacity-building-training-specialist',
    'Capacity Building / Training Specialist',
    'Salohiyatni oshirish / O‘qitish mutaxassisi',
    'Специалист по развитию потенциала / обучению',
  ),
  seat(
    'change-management-specialist',
    'Change Management Specialist',
    'O‘zgarishlarni boshqarish mutaxassisi',
    'Специалист по управлению изменениями',
  ),
  seat('land-surveyor', 'Land Surveyor', 'Geodezist / Yer o‘lchovchi', 'Геодезист / землемер'),
  seat('gis-specialist', 'GIS Specialist', 'GIS mutaxassisi', 'Специалист по ГИС'),
  seat(
    'valuation-compensation-specialist',
    'Valuation / Compensation Specialist',
    'Baholash / Kompensatsiya mutaxassisi',
    'Специалист по оценке / компенсациям',
  ),
  seat(
    'ict-telecom-engineer',
    'ICT / Telecom Engineer',
    'AKT / Telekommunikatsiya muhandisi',
    'Инженер по ИКТ / телекоммуникациям',
  ),
  seat(
    'mis-specialist',
    'Management Information System (MIS) Specialist',
    'Boshqaruv axborot tizimi (MIS) mutaxassisi',
    'Специалист по управленческим информационным системам (MIS)',
  ),
  seat(
    'remote-sensing-specialist',
    'Remote Sensing Specialist',
    'Masofadan zondlash mutaxassisi',
    'Специалист по дистанционному зондированию',
  ),
  seat(
    'bim-manager-digital-engineering-specialist',
    'BIM Manager / Digital Engineering Specialist',
    'BIM menejeri / Raqamli muhandislik mutaxassisi',
    'BIM-менеджер / специалист по цифровому инжинирингу',
  ),
  seat(
    'cybersecurity-specialist',
    'Cybersecurity Specialist',
    'Kiberxavfsizlik mutaxassisi',
    'Специалист по кибербезопасности',
  ),
  seat(
    'smart-city-digital-twin-specialist',
    'Smart City / Digital Twin Specialist',
    'Aqlli shahar / Raqamli egizak mutaxassisi',
    'Специалист по умному городу / цифровым двойникам',
  ),
  seat(
    'dam-safety-panel-expert',
    'Dam Safety Panel Expert',
    'To‘g‘onlar xavfsizligi bo‘yicha panel eksperti',
    'Эксперт панели по безопасности плотин',
  ),
  seat(
    'fidic-adjudicator-dab-member',
    'FIDIC Certified Adjudicator / DAB Member',
    'FIDIC sertifikatlangan adjudikatori / Nizolarni hal qilish kengashi (DAB) a’zosi',
    'Сертифицированный адъюдикатор FIDIC / член Совета по урегулированию споров (DAB)',
  ),
  seat(
    'independent-es-panel-expert',
    'Independent E&S Panel Expert',
    'Mustaqil ekologik va ijtimoiy (E&S) panel eksperti',
    'Эксперт независимой экологической и социальной панели (E&S)',
  ),
];
