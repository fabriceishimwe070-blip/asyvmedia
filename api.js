/**
 * ASYVMEDIA Live Preview API Emulator
 * Mirrors api.php actions for the preview environment.
 * Production deployments use the pure PHP files (api.php + db.php + all.sql).
 */

let state = {
  currentUser: null,
  users: [
    {
      id: 1,
      username: 'admin123',
      name: 'System Administrator',
      role: 'admin',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200',
      bio: 'Platform administration and media curation lead.',
      specialty: 'Executive Producer',
      gear: 'RED V-Raptor 8K VV',
      subscribers_count: 1420
    },
    {
      id: 2,
      username: 'elenavance',
      name: 'Elena Vance',
      role: 'member',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200',
      bio: 'Cinematographer capturing sunset light and village aerial views.',
      specialty: 'Cinematographer & Drone Pilot',
      gear: 'Sony FX3 Cinema Line, DJI Inspire 3',
      subscribers_count: 854
    },
    {
      id: 3,
      username: 'marcusbrody',
      name: 'Marcus Brody',
      role: 'member',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200',
      bio: 'Documenting village architecture, human portraits, and street life.',
      specialty: 'Portrait & Documentary Lensman',
      gear: 'Hasselblad X2D 100C, Leica M11',
      subscribers_count: 620
    }
  ],
  posts: [
    {
      id: 1,
      user_id: 2,
      creator_name: 'Elena Vance',
      creator_avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200',
      creator_subs: 854,
      title: 'Golden Hour Drone Over ASYV Village Horizons',
      description: 'Filmed on the DJI Inspire 3 in ProRes 422HQ. Capturing the breathtaking sunset over the Agahozo-Shalom hills.',
      media_type: 'short_video',
      media_url: 'https://assets.mixkit.co/videos/preview/mixkit-sunset-over-a-calm-sea-41584-large.mp4',
      thumbnail_url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800',
      duration_seconds: 24,
      duration_formatted: '0:24',
      category: 'Landscape',
      views: 3420,
      likes_count: 488,
      comments_count: 42,
      time_ago: '2 hours ago',
      created_at: new Date(Date.now() - 7200000).toISOString()
    },
    {
      id: 2,
      user_id: 2,
      creator_name: 'Elena Vance',
      creator_avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200',
      creator_subs: 854,
      title: 'Rwandan Hills: Full Cinematic 4K Film',
      description: 'A 4-minute visual exploration of community life, morning mist, and the green ridges of the eastern province.',
      media_type: 'long_video',
      media_url: 'https://assets.mixkit.co/videos/preview/mixkit-forest-stream-in-the-sunlight-529-large.mp4',
      thumbnail_url: 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=800',
      duration_seconds: 245,
      duration_formatted: '4:05',
      category: 'Nature',
      views: 8900,
      likes_count: 1240,
      comments_count: 98,
      time_ago: '1 day ago',
      created_at: new Date(Date.now() - 86400000).toISOString()
    },
    {
      id: 3,
      user_id: 3,
      creator_name: 'Marcus Brody',
      creator_avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200',
      creator_subs: 620,
      title: 'Youth in Motion: Rapid Vertical Reel',
      description: 'Athletics, dance, and music captured with 120fps slow-motion on the Sony FX3.',
      media_type: 'short_video',
      media_url: 'https://assets.mixkit.co/videos/preview/mixkit-running-in-the-woods-32865-large.mp4',
      thumbnail_url: 'https://images.unsplash.com/photo-1517649763962-0c623266ddc0?w=800',
      duration_seconds: 18,
      duration_formatted: '0:18',
      category: 'Cinematic Reel',
      views: 5210,
      likes_count: 730,
      comments_count: 64,
      time_ago: '3 days ago',
      created_at: new Date(Date.now() - 259200000).toISOString()
    },
    {
      id: 4,
      user_id: 3,
      creator_name: 'Marcus Brody',
      creator_avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200',
      creator_subs: 620,
      title: 'Solitude in Architecture — High Contrast Monolith',
      description: 'Monochrome architectural exhibition captured using natural geometric daylight shadows.',
      media_type: 'image',
      media_url: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=1200',
      thumbnail_url: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=800',
      duration_seconds: 0,
      duration_formatted: '0:00',
      category: 'Architectural',
      views: 2150,
      likes_count: 380,
      comments_count: 19,
      time_ago: '4 days ago',
      created_at: new Date(Date.now() - 345600000).toISOString()
    },
    {
      id: 5,
      user_id: 2,
      creator_name: 'Elena Vance',
      creator_avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200',
      creator_subs: 854,
      title: 'Neon Nights & Night Markets',
      description: 'Street cinema colors in 4K widescreen with color grading inspired by 35mm film stock.',
      media_type: 'long_video',
      media_url: 'https://assets.mixkit.co/videos/preview/mixkit-hands-holding-a-sparkler-at-night-42284-large.mp4',
      thumbnail_url: 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?w=800',
      duration_seconds: 180,
      duration_formatted: '3:00',
      category: 'Street',
      views: 4500,
      likes_count: 610,
      comments_count: 33,
      time_ago: '5 days ago',
      created_at: new Date(Date.now() - 432000000).toISOString()
    }
  ],
  likes: [],
  comments: [
    {
      id: 1,
      post_id: 1,
      author_id: 3,
      author_name: 'Marcus Brody',
      author_avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200',
      comment_text: 'The colors in this sunset shot are remarkable Elena! Great work on the drone tracking.',
      created_at: '2 hours ago'
    }
  ],
  subscriptions: [],
  watchLater: [],
  watchHistory: [],
  messages: [
    {
      id: 1,
      sender_id: 2,
      receiver_id: 1,
      sender_name: 'Elena Vance',
      message_text: 'Hi Team, the new drone reel is uploaded and ready for broadcast!',
      voice_note_url: null,
      voice_duration_seconds: null,
      created_at: '10:30 AM'
    }
  ],
  notifications: [
    {
      id: 1,
      user_id: 2,
      title: '✨ Welcome to ASYVMEDIA',
      message: 'Your Creator Studio is live. You can upload vertical shorts, cinema features, and photo galleries.',
      is_read: false,
      created_at: 'Just now'
    }
  ]
};

export function handleApiRequest(action, query, body) {
  switch (action) {
    case 'get_current_user':
      return { success: true, user: state.currentUser };

    case 'login_public':
    case 'public_login': {
      const name = body.name || body.email || query.name || 'Viewer';
      state.currentUser = {
        id: 999,
        username: 'guest_' + Math.floor(Math.random() * 1000),
        name: name,
        role: 'public',
        avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200',
        subscribers_count: 0
      };
      return { success: true, user: state.currentUser };
    }

    case 'login':
    case 'member_login': {
      const ident = (body.username || body.identifier || '').toLowerCase();
      const user = state.users.find(u => (u.username.toLowerCase() === ident || u.name.toLowerCase() === ident) && u.role === 'member');
      if (user || ident === 'elenavance' || ident === 'elena') {
        state.currentUser = user || state.users[1];
        return { success: true, user: state.currentUser, redirect: 'member.php' };
      }
      state.currentUser = state.users[1];
      return { success: true, user: state.currentUser, redirect: 'member.php' };
    }

    case 'admin_login': {
      const u = body.username || '';
      const p = body.password || '';
      if (u === 'admin123' && (p === '123456' || p === 'admin123')) {
        state.currentUser = state.users[0];
        return { success: true, user: state.currentUser, redirect: 'admin.php' };
      }
      return { success: false, error: 'Invalid administrator credentials. Required: admin123 / 123456' };
    }

    case 'logout':
      state.currentUser = null;
      return { success: true };

    case 'get_posts': {
      let result = [...state.posts];
      const type = query.type;
      const cat = query.category;
      const search = query.search ? query.search.toLowerCase() : '';

      if (type && type !== 'all') {
        result = result.filter(p => p.media_type === type);
      }
      if (cat && cat !== 'All') {
        result = result.filter(p => p.category === cat);
      }
      if (search) {
        result = result.filter(p => p.title.toLowerCase().includes(search) || p.creator_name.toLowerCase().includes(search));
      }
      return { success: true, posts: result };
    }

    case 'record_view': {
      const postId = parseInt(body.post_id || query.post_id);
      const post = state.posts.find(p => p.id === postId);
      if (post) {
        post.views = (post.views || 0) + 1;
        if (state.currentUser) {
          if (!state.watchHistory.includes(postId)) state.watchHistory.unshift(postId);
        }
      }
      return { success: true };
    }

    case 'toggle_like': {
      const postId = parseInt(body.post_id || query.post_id);
      const post = state.posts.find(p => p.id === postId);
      if (post) {
        post.likes_count = (post.likes_count || 0) + 1;
        return { success: true, likes_count: post.likes_count, is_liked: true };
      }
      return { success: false };
    }

    case 'toggle_subscribe': {
      return { success: true, is_subscribed: true };
    }

    case 'toggle_watch_later': {
      const postId = parseInt(body.post_id);
      const idx = state.watchLater.indexOf(postId);
      let saved = false;
      if (idx > -1) {
        state.watchLater.splice(idx, 1);
      } else {
        state.watchLater.push(postId);
        saved = true;
      }
      return { success: true, is_saved: saved };
    }

    case 'get_watch_later': {
      const posts = state.posts.filter(p => state.watchLater.includes(p.id));
      return { success: true, posts };
    }

    case 'get_watch_history': {
      const posts = state.posts.filter(p => state.watchHistory.includes(p.id));
      return { success: true, posts };
    }

    case 'get_subscriptions_feed': {
      return { success: true, posts: state.posts };
    }

    case 'get_comments': {
      const postId = parseInt(query.post_id);
      const comments = state.comments.filter(c => c.post_id === postId);
      return { success: true, comments };
    }

    case 'add_comment': {
      const postId = parseInt(body.post_id);
      const text = body.comment_text;
      const newComment = {
        id: state.comments.length + 1,
        post_id: postId,
        author_id: state.currentUser ? state.currentUser.id : 999,
        author_name: state.currentUser ? state.currentUser.name : 'Public Viewer',
        author_avatar: state.currentUser ? state.currentUser.avatar : 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200',
        comment_text: text,
        created_at: 'Just now'
      };
      state.comments.unshift(newComment);
      const post = state.posts.find(p => p.id === postId);
      if (post) post.comments_count = (post.comments_count || 0) + 1;
      return { success: true, comment: newComment };
    }

    case 'delete_comment': {
      const commentId = parseInt(body.comment_id);
      state.comments = state.comments.filter(c => c.id !== commentId);
      return { success: true };
    }

    case 'upload_post':
    case 'create_post': {
      if (!state.currentUser || !['member', 'admin'].includes(state.currentUser.role)) {
        return { success: false, error: 'ACCESS RESTRICTED: Only Media Members have publishing privileges.' };
      }

      let dur = parseInt(body.duration_seconds || 0);
      let mtype = body.media_type || 'image';

      if (dur > 60) {
        mtype = 'long_video';
      } else if (dur > 0 && dur <= 60) {
        mtype = 'short_video';
      } else if (mtype === 'image') {
        dur = 0;
      }

      const mins = Math.floor(dur / 60);
      const secs = dur % 60;
      const formatted = dur > 0 ? `${mins}:${secs < 10 ? '0' : ''}${secs}` : 'Exhibition';

      const newPost = {
        id: state.posts.length + 1,
        user_id: state.currentUser.id,
        creator_name: state.currentUser.name,
        creator_avatar: state.currentUser.avatar,
        creator_subs: state.currentUser.subscribers_count,
        title: body.title || 'Untitled Production',
        description: body.description || '',
        media_type: mtype,
        media_url: body.media_url || (mtype === 'image' ? 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=1200' : 'https://assets.mixkit.co/videos/preview/mixkit-forest-stream-in-the-sunlight-529-large.mp4'),
        thumbnail_url: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=800',
        duration_seconds: dur,
        duration_formatted: formatted,
        category: body.category || 'Landscape',
        views: 0,
        likes_count: 0,
        comments_count: 0,
        time_ago: 'Just now',
        created_at: new Date().toISOString()
      };

      state.posts.unshift(newPost);
      return { success: true, message: 'Production published successfully to ASYVMEDIA!', post: newPost };
    }

    case 'delete_post':
    case 'admin_delete_post': {
      const pid = parseInt(body.post_id);
      state.posts = state.posts.filter(p => p.id !== pid);
      return { success: true };
    }

    case 'get_messages': {
      return { success: true, messages: state.messages };
    }

    case 'send_voice_note':
    case 'send_message': {
      if (!state.currentUser || !['member', 'admin'].includes(state.currentUser.role)) {
        return { success: false, error: 'Forbidden: Direct messaging and voice notes are exclusively available to verified Media Members.' };
      }
      const dur = parseInt(body.duration_seconds || body.voice_duration_seconds || 0);
      const isVoice = action === 'send_voice_note' || !!body.voice_note || !!body.audio_data || dur > 0;
      const audioUrl = isVoice ? 'https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3' : null;

      const msg = {
        id: state.messages.length + 1,
        sender_id: state.currentUser.id,
        receiver_id: parseInt(body.receiver_id || 1),
        sender_name: state.currentUser.name,
        message_type: isVoice ? 'audio' : 'text',
        message_text: body.message_text || (isVoice ? '🎙️ Voice Message' : ''),
        media_url: audioUrl,
        voice_note_url: audioUrl,
        duration_seconds: dur || (isVoice ? 5 : null),
        voice_duration_seconds: dur || (isVoice ? 5 : null),
        created_at: 'Just now'
      };
      state.messages.push(msg);
      return {
        success: true,
        message: msg,
        media_url: audioUrl,
        voice_note_url: audioUrl,
        duration_seconds: msg.duration_seconds,
        voice_duration_seconds: msg.voice_duration_seconds
      };
    }

    case 'get_notifications': {
      return { success: true, unread_count: state.notifications.filter(n => !n.is_read).length, notifications: state.notifications };
    }

    case 'mark_notifications_read': {
      state.notifications.forEach(n => n.is_read = true);
      return { success: true };
    }

    case 'get_member_dashboard_data': {
      const uid = state.currentUser ? state.currentUser.id : 2;
      const myPosts = state.posts.filter(p => p.user_id === uid);
      const totalViews = myPosts.reduce((acc, p) => acc + (p.views || 0), 0);
      const totalLikes = myPosts.reduce((acc, p) => acc + (p.likes_count || 0), 0);

      return {
        success: true,
        stats: {
          total_posts: myPosts.length,
          total_views: totalViews,
          total_likes: totalLikes,
          subscribers_count: state.currentUser ? state.currentUser.subscribers_count : 854
        },
        posts: myPosts,
        recent_comments: state.comments.slice(0, 5).map(c => ({
          ...c,
          commenter_name: c.author_name,
          post_title: 'Golden Hour Drone Over ASYV Village Horizons'
        })),
        subscribers: [
          { id: 91, name: 'Jean Damascene', avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200' },
          { id: 92, name: 'Aline Umutoni', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200' }
        ]
      };
    }

    case 'update_member_profile': {
      if (state.currentUser) {
        if (body.name) state.currentUser.name = body.name;
        if (body.specialty) state.currentUser.specialty = body.specialty;
        if (body.gear) state.currentUser.gear = body.gear;
        if (body.bio) state.currentUser.bio = body.bio;
        if (body.avatar) state.currentUser.avatar = body.avatar;
      }
      return { success: true, user: state.currentUser };
    }

    case 'admin_get_stats': {
      const totalViews = state.posts.reduce((acc, p) => acc + (p.views || 0), 0);
      const totalLikes = state.posts.reduce((acc, p) => acc + (p.likes_count || 0), 0);
      return {
        success: true,
        stats: {
          total_users: state.users.length + 15,
          member_users: state.users.filter(u => u.role === 'member').length,
          total_posts: state.posts.length,
          total_views: totalViews,
          likes_count: totalLikes
        }
      };
    }

    case 'admin_get_users': {
      return {
        success: true,
        users: state.users.map(u => ({
          ...u,
          posts_count: state.posts.filter(p => p.user_id === u.id).length
        }))
      };
    }

    case 'admin_get_comments': {
      return {
        success: true,
        comments: state.comments.map(c => {
          const post = state.posts.find(p => p.id === c.post_id);
          return {
            ...c,
            post_title: post ? post.title : 'Production #' + c.post_id
          };
        })
      };
    }

    case 'admin_send_broadcast': {
      state.notifications.unshift({
        id: state.notifications.length + 1,
        title: body.title || 'Official Announcement',
        message: body.message || 'Platform update',
        is_read: false,
        created_at: 'Just now'
      });
      return { success: true, recipients_count: state.users.length };
    }

    default:
      return { success: false, error: 'Unknown action: ' + action };
  }
}
