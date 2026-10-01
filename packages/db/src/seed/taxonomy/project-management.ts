import type { ExpertFamilySeed } from '../types.js';

export const PROJECT_MANAGEMENT: ExpertFamilySeed = {
  slug: 'project-management',
  name: {
    en: 'Project management',
    uz: 'Loyiha boshqaruvi',
    ru: 'Управление проектами',
  },
  roles: [
    {
      slug: 'team-leader',
      name: {
        en: 'Team Leader / Project Director',
        uz: 'Jamoa rahbari / Loyiha direktori',
        ru: 'Руководитель группы / Директор проекта',
      },
      signalTerms: ['Team Leader', 'TL', 'QCBS', 'PIU', 'PMU'],
    },
    {
      slug: 'deputy-team-leader',
      name: {
        en: 'Deputy Team Leader',
        uz: 'Jamoa rahbari o‘rinbosari',
        ru: 'Заместитель руководителя группы',
      },
      signalTerms: [],
    },
    {
      slug: 'project-manager',
      name: {
        en: 'Project Manager',
        uz: 'Loyiha menejeri',
        ru: 'Менеджер проекта',
      },
      signalTerms: ['PMP', 'PRINCE2'],
    },
    {
      slug: 'monitoring-evaluation-specialist',
      name: {
        en: 'M&E Specialist',
        uz: 'Monitoring va baholash mutaxassisi',
        ru: 'Специалист по мониторингу и оценке',
      },
      signalTerms: ['results framework', 'logframe', 'theory of change', 'DLI'],
    },
    {
      slug: 'institutional-development-specialist',
      name: {
        en: 'Institutional Development Specialist',
        uz: 'Institutsional rivojlanish mutaxassisi',
        ru: 'Специалист по институциональному развитию',
      },
      signalTerms: ['capacity building', 'institutional assessment'],
    },
    {
      slug: 'training-capacity-building-specialist',
      name: {
        en: 'Training / Capacity Building Specialist',
        uz: 'O‘qitish / Salohiyatni oshirish mutaxassisi',
        ru: 'Специалист по обучению / наращиванию потенциала',
      },
      signalTerms: ['training needs assessment', 'ToT'],
    },
  ],
};
