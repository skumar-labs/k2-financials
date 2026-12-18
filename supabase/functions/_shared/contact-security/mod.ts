// Reusable contact-form security module.
// Copy this folder into another Supabase project, apply the matching migration,
// and call handleContactRequest() from an edge function. See CONTACT_FORM_SETUP.md.

export * from './config.ts';
export * from './validation.ts';
export * from './request.ts';
export * from './turnstile.ts';
export * from './email.ts';
export * from './store.ts';
export * from './handler.ts';
