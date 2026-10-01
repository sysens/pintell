import { jsonValueSchema } from '@pintell/contracts';
import { z } from 'zod';

/**
 * `/api/v2/projects?id=…`: the project record keyed by its id. An unknown id
 * comes back as an empty object or list rather than as a 404.
 */
export const projectsResponseSchema = z.object({
  projects: jsonValueSchema.optional(),
});

/** `/api/v3/projects?status_exact=Pipeline`: projects keyed by id, and the total for paging. */
export const pipelineResponseSchema = z.object({
  projects: jsonValueSchema.optional(),
  total: z.union([z.string(), z.number()]).optional(),
});

/**
 * `/api/v3/wds?projectid=…`: documents keyed by document id, next to a
 * `facets` block that is not a document. `total` drives pagination.
 */
export const documentsResponseSchema = z.object({
  documents: z.record(z.string(), jsonValueSchema).optional(),
  total: z.union([z.string(), z.number()]).optional(),
});
