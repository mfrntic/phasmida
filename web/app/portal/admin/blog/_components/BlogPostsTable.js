'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { FiEdit2, FiEyeOff, FiMoreHorizontal, FiSend, FiTrash2 } from 'react-icons/fi';
import portalStyles from '../../../portal.module.css';
import Spinner from '@/app/portal/components/Spinner';

function formatDateTime(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('hr-HR');
}

export default function BlogPostsTable({ posts, isLoading, actionPostId, onAction }) {
  const [openMenuId, setOpenMenuId] = useState(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const menuRef = useRef(null);
  const triggerRefs = useRef(new Map());

  useEffect(() => {
    if (!openMenuId) {
      return undefined;
    }

    function handlePointerDown(event) {
      const triggerElement = triggerRefs.current.get(openMenuId);
      if (menuRef.current?.contains(event.target) || triggerElement?.contains(event.target)) {
        return;
      }
      setOpenMenuId(null);
    }

    function handleEscape(event) {
      if (event.key === 'Escape') {
        setOpenMenuId(null);
      }
    }

    function handleViewportChange() {
      setOpenMenuId(null);
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [openMenuId]);

  function setTriggerRef(postId, element) {
    if (!element) {
      triggerRefs.current.delete(postId);
      return;
    }
    triggerRefs.current.set(postId, element);
  }

  function toggleActionMenu(postId) {
    if (openMenuId === postId) {
      setOpenMenuId(null);
      return;
    }

    const triggerElement = triggerRefs.current.get(postId);
    if (!triggerElement) {
      return;
    }

    const rect = triggerElement.getBoundingClientRect();
    const menuWidth = 220;
    const viewportPadding = 8;
    const left = Math.max(
      viewportPadding,
      Math.min(window.innerWidth - menuWidth - viewportPadding, rect.right - menuWidth),
    );

    setMenuPosition({
      top: rect.bottom + 6,
      left,
    });
    setOpenMenuId(postId);
  }

  const menuPost = openMenuId ? posts.find((post) => post.id === openMenuId) : null;
  const menuIsBusy = menuPost ? actionPostId === menuPost.id : false;
  const menuIsPublished = menuPost ? menuPost.status === 'published' : false;

  return (
    <div className={portalStyles.tableWrap}>
      <table className={portalStyles.table}>
        <thead>
          <tr>
            <th>Title</th>
            <th>Slug</th>
            <th>Category</th>
            <th>Status</th>
            <th>Updated</th>
            <th className={portalStyles.tableActionsHeader}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            <tr>
              <td colSpan={6}><Spinner /> Loading blog posts...</td>
            </tr>
          ) : null}

          {!isLoading && posts.length === 0 ? (
            <tr>
              <td colSpan={6}>No blog posts found.</td>
            </tr>
          ) : null}

          {!isLoading
            ? posts.map((post) => {
                const isPublished = post.status === 'published';
                return (
                  <tr key={post.id}>
                    <td>{post.title}</td>
                    <td>{post.slug}</td>
                    <td>{post.category}</td>
                    <td>
                      <span className={`${portalStyles.badge} ${isPublished ? portalStyles.online : portalStyles.offline}`}>
                        {post.status}
                      </span>
                    </td>
                    <td>{formatDateTime(post.updatedAt)}</td>
                    <td className={portalStyles.tableActionsCell}>
                      <button
                        type="button"
                        className={portalStyles.actionMenuTriggerPlain}
                        aria-label="Open actions menu"
                        aria-expanded={openMenuId === post.id}
                        onClick={() => toggleActionMenu(post.id)}
                        ref={(element) => setTriggerRef(post.id, element)}
                      >
                        <FiMoreHorizontal aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })
            : null}
        </tbody>
      </table>

      {menuPost ? (
        <div
          ref={menuRef}
          className={portalStyles.actionMenuDropdownFloating}
          style={{ top: `${menuPosition.top}px`, left: `${menuPosition.left}px` }}
        >
          <Link
            href={`/portal/admin/blog/${menuPost.id}`}
            className={portalStyles.actionMenuItem}
            onClick={() => setOpenMenuId(null)}
          >
            <FiEdit2 className={portalStyles.actionMenuItemIcon} aria-hidden="true" />
            Edit post
          </Link>

          {menuIsPublished ? (
            <button
              type="button"
              className={portalStyles.actionMenuItem}
              disabled={menuIsBusy}
              onClick={() => {
                setOpenMenuId(null);
                onAction(menuPost.id, `/posts/${menuPost.id}/unpublish`, 'POST', 'Post moved to draft');
              }}
            >
              <FiEyeOff className={portalStyles.actionMenuItemIcon} aria-hidden="true" />
              Unpublish post
            </button>
          ) : (
            <button
              type="button"
              className={portalStyles.actionMenuItem}
              disabled={menuIsBusy}
              onClick={() => {
                setOpenMenuId(null);
                onAction(menuPost.id, `/posts/${menuPost.id}/publish`, 'POST', 'Post published');
              }}
            >
              <FiSend className={portalStyles.actionMenuItemIcon} aria-hidden="true" />
              Publish post
            </button>
          )}

          <div className={portalStyles.actionMenuDivider} role="separator" />

          <button
            type="button"
            className={`${portalStyles.actionMenuItem} ${portalStyles.actionMenuItemDanger}`}
            disabled={menuIsBusy}
            onClick={() => {
              setOpenMenuId(null);
              onAction(menuPost.id, `/posts/${menuPost.id}`, 'DELETE', 'Post deleted');
            }}
          >
            <FiTrash2 className={portalStyles.actionMenuItemIcon} aria-hidden="true" />
            Delete post
          </button>
        </div>
      ) : null}
    </div>
  );
}
