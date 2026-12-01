import { notFound } from 'next/navigation';
import { PostForm } from '@/components/admin/PostForm';

export default async function AdminEditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <PostForm postId={id} />;
}
