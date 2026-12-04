export { EducationScreen } from './ui/EducationScreen';
export { educationRepository } from './data/education.repository';
export {
  buildEducationSummary,
  EDUCATION_TIPS,
  EDUCATION_TOPICS,
  filterEducationTips,
  isValidEducationTipId,
} from './domain/tipsCatalog';
export type {
  EducationActionRoute,
  EducationCatalogSummary,
  EducationTip,
  EducationTipCategory,
  EducationTipWithStatus,
  EducationTopic,
} from './domain/types';
