/* Fictional preview accounts only. Never load production credentials here. */
const { PrismaClient } = require('@prisma/client');
const { defaultSettings } = require('../../apps/admin/src/graphql/db/seed/constants.js');
const prisma = new PrismaClient();

async function seed() {
  if (process.env.LETTERPAD_PREVIEW !== 'true' || process.env.DATABASE_URL !== 'file:/preview/letterpad.db') {
    throw new Error('This seed only runs against the isolated preview SQLite database');
  }
  const role = await prisma.role.upsert({ where: { name: 'AUTHOR' }, create: { name: 'AUTHOR' }, update: {} });
  const permission = await prisma.permission.upsert({ where: { name: 'MANAGE_OWN_POSTS' }, create: { name: 'MANAGE_OWN_POSTS' }, update: {} });
  if (!await prisma.rolePermissions.findFirst({ where: { role_id: role.id, permission_id: permission.id } })) {
    await prisma.rolePermissions.create({ data: { role_id: role.id, permission_id: permission.id } });
  }
  for (const [id, name] of [['owner', 'Demo Publisher'], ['writer', 'Demo Writer'], ['reader', 'Demo Reader'], ['outsider', 'Other Publisher']]) {
    await prisma.author.upsert({
      where: { id: `preview-${id}` }, update: {},
      create: { id: `preview-${id}`, name, username: `demo-${id}`, email: `${id}@example.test`,
        role_id: role.id, verified: true, emailVerified: new Date(), register_step: 'Registered',
        avatar: '', bio: '', social: '{}', profile_updated: true },
    });
  }
  for (const [owner, name, slug] of [['owner', 'The Demo Review', 'demo-review'], ['outsider', 'Another Publication', 'other-publication']]) {
    const id = `preview-${owner}`;
    const site = new URL(process.env.PREVIEW_CLIENT_URL || 'http://localhost:18900');
    if (owner !== 'owner') site.searchParams.set('publication', id);
    await prisma.publication.upsert({ where: { id }, update: {}, create: { id, owner_id: id, name, slug } });
    await prisma.publicationMember.upsert({ where: { publication_id_author_id: { publication_id: id, author_id: id } }, update: {}, create: { publication_id: id, author_id: id, role: 'owner' } });
    await prisma.setting.upsert({ where: { author_id: id }, update: { site_url: site.href },
      create: { ...defaultSettings, site_title: name, theme: 'air', author_id: id, publication_id: id,
        site_url: site.href } });
  }
  await prisma.publicationMember.upsert({ where: { publication_id_author_id: { publication_id: 'preview-owner', author_id: 'preview-writer' } }, update: {}, create: { publication_id: 'preview-owner', author_id: 'preview-writer', role: 'writer' } });
  const stories = [
    ['welcome', 'A publication with more than one voice', 'preview-owner', 'preview-owner', 'published'],
    ['writers-story', 'A story from the invited writer', 'preview-writer', 'preview-owner', 'published'],
    ['writers-draft', 'The writer’s private draft', 'preview-writer', 'preview-owner', 'draft'],
    ['owners-draft', 'The publisher’s private draft', 'preview-owner', 'preview-owner', 'draft'],
    ['other-story', 'A separate publication', 'preview-outsider', 'preview-outsider', 'published'],
  ];
  for (const [slug, title, author_id, publication_id, status] of stories) {
    await prisma.post.upsert({ where: { id: `preview-${slug}` }, update: {}, create: {
      id: `preview-${slug}`, slug, title, author_id, publication_id, status,
      html: '<p>This fictional story demonstrates publication ownership and individual writer attribution. Use the dashboard to invite another writer, create a draft, and publish it under the same publication.</p>',
      html_draft: '<p>This draft belongs to its writer and publication.</p>', excerpt: 'A fictional story for testing team publishing in Letterpad.',
      publishedAt: status === 'published' ? new Date() : null, stats: '{}', reading_time: '1',
    } });
  }
  console.log('Preview ready: owner, writer, reader, outsider @example.test');
}
seed().finally(() => prisma.$disconnect());
