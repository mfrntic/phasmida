/**
 * Validation schemas for API endpoints
 * Using Zod for runtime validation
 */

import { z } from 'zod';

/**
 * Blog Category Schema
 */
const BlogCategorySchema = z.object({
  _id: z.any().optional(),
  name: z.string().min(1),
  slug: z.string().min(1),
  description: z.string().optional(),
});

/**
 * Blog Post Schema
 */
const BlogImageSchema = z.object({
  url: z.string().min(1),
  name: z.string().optional().nullable(),
  alt: z.string().optional().nullable(),
  isCover: z.boolean().optional(),
});

const BlogPostSchema = z.object({
  _id: z.any().optional(),
  locale: z.enum(['hr', 'en']),
  title: z.string().min(1),
  slug: z.string().min(1),
  category: z.string(),
  excerpt: z.string(),
  body: z.string(),
  author: z.string(),
  image: z.string().optional().nullable(),
  imageName: z.string().optional().nullable(),
  images: z.array(BlogImageSchema).max(10).default([]),
  publishedAt: z.string().datetime().optional(),
  createdAt: z.any().optional(),
  updatedAt: z.any().optional(),
  published: z.boolean().default(true),
});

/**
 * Product Schema
 */
const ProductSchema = z.object({
  _id: z.any().optional(),
  locale: z.enum(['hr', 'en']),
  name: z.string().min(1),
  sku: z.string().min(1),
  category: z.string(),
  price: z.number().positive(),
  description: z.string(),
  image: z.string().optional(),
  available: z.boolean().default(true),
  createdAt: z.any().optional(),
  updatedAt: z.any().optional(),
});

/**
 * Query Filters Schema
 */
const BlogPostFiltersSchema = z.object({
  locale: z.enum(['hr', 'en']).default('en'),
  category: z.string().optional(),
  limit: z.coerce.number().int().positive().default(10),
  skip: z.coerce.number().int().nonnegative().default(0),
  search: z.string().optional(),
});

const ProductFiltersSchema = z.object({
  locale: z.enum(['hr', 'en']).default('en'),
  category: z.string().optional(),
  limit: z.coerce.number().int().positive().default(20),
  skip: z.coerce.number().int().nonnegative().default(0),
});

/**
 * Form Submission Schemas
 */
const WaitlistSubmissionSchema = z.object({
  email: z.string().email(),
  fullName: z.string().min(2).max(100),
  country: z.string().min(2).max(80),
  locale: z.enum(['hr', 'en']).default('en'),
  interestKey: z.string().min(3).max(120).regex(/^[a-z0-9:-]+$/),
  interestLabel: z.string().min(2).max(120),
  productRef: z.string().min(1).max(80).optional(),
  source: z.string().max(100).optional(),
  tier: z.enum(['founder', 'early-bird', 'standard']).default('standard'),
  pledgeAmount: z.number().nonnegative().max(100000).optional(),
  consent: z.literal(true),
});

const WaitlistStatusQuerySchema = z.object({
  email: z.string().email(),
  interestKey: z.string().min(3).max(120).regex(/^[a-z0-9:-]+$/),
});

const ContactSubmissionSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  subject: z.string().min(3).max(150),
  message: z.string().min(10).max(5000),
  locale: z.enum(['hr', 'en']).default('en'),
});

const NewsletterSubmissionSchema = z.object({
  email: z.string().email(),
  locale: z.enum(['hr', 'en']).default('en'),
  consent: z.literal(true),
});

/**
 * API Response wrapper
 */
function createSuccessResponse(data, meta = {}) {
  return {
    status: 'success',
    data,
    meta: {
      timestamp: new Date().toISOString(),
      ...meta,
    },
  };
}

function createErrorResponse(message, code = 'INTERNAL_ERROR', details = null) {
  return {
    status: 'error',
    error: {
      message,
      code,
      details,
    },
  };
}

export {
  BlogCategorySchema,
  BlogPostSchema,
  ProductSchema,
  BlogPostFiltersSchema,
  ProductFiltersSchema,
  WaitlistSubmissionSchema,
  WaitlistStatusQuerySchema,
  ContactSubmissionSchema,
  NewsletterSubmissionSchema,
  createSuccessResponse,
  createErrorResponse,
};
