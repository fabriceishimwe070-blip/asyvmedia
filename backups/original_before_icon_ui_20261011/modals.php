<!-- ========================================================== -->
<!-- ASYV Media - Platform Modals Component                     -->
<!-- ========================================================== -->

<!-- MODAL 1: Near-Whole-Page Video Theater (~94vw x ~88vh) -->
<div class="modal-backdrop" id="video-theater-modal" onclick="closeModal('video-theater-modal')">
  <div class="theater-container" onclick="event.stopPropagation()">
    <button class="modal-close-btn" onclick="closeModal('video-theater-modal')">✕</button>
    <div class="theater-stage">
      <video id="theater-video-player" style="max-height:100%; max-width:100%; object-fit:contain; border-radius:18px;" controls autoplay loop></video>
    </div>
    <div class="theater-sidebar">
      <div style="padding:1.25rem; border-bottom:1px solid var(--dark-border); display:flex; align-items:center; gap:12px;">
        <img id="theater-creator-avatar" src="" style="width:40px; height:40px; border-radius:50%; object-fit:cover; border:2px solid var(--rose-primary);">
        <div>
          <h4 id="theater-creator-name" style="font-size:0.9rem; font-weight:800; color:#fff;"></h4>
          <span style="font-size:0.75rem; color:var(--dark-text-muted);">Creator • Media Member</span>
        </div>
      </div>
      <div style="padding:1rem; border-bottom:1px solid var(--dark-border);">
        <h3 id="theater-title" style="font-size:1rem; font-weight:800; color:#fff;"></h3>
        <p id="theater-desc" style="font-size:0.8rem; color:var(--dark-text-muted); margin-top:4px;"></p>
        <div style="margin-top:10px; display:flex; align-items:center; gap:12px;">
          <button class="btn-primary" style="padding:5px 12px; font-size:0.75rem;" onclick="toggleLike(currentPostId, this)">
            ♥ Like (<span id="theater-likes-count">0</span>)
          </button>
        </div>
      </div>
      <div class="comments-list" id="modal-comments-list"></div>
      <form class="comment-form" onsubmit="return submitComment(this)">
        <input type="text" name="comment_text" placeholder="Add a public comment..." required>
        <button type="submit" class="btn-primary" style="padding:6px 14px; font-size:0.75rem;">Post</button>
      </form>
    </div>
  </div>
</div>

<!-- MODAL 2: Flat TV Exhibition Gallery Modal -->
<div class="modal-backdrop" id="gallery-modal" onclick="closeModal('gallery-modal')">
  <div class="gallery-container" onclick="event.stopPropagation()">
    <button class="modal-close-btn" onclick="closeModal('gallery-modal')">✕</button>
    <div class="theater-stage">
      <img id="gallery-image-display" src="" style="max-height:100%; max-width:100%; object-fit:contain; border-radius:12px;" alt="">
    </div>
    <div class="theater-sidebar">
      <div style="padding:1.25rem; border-bottom:1px solid var(--dark-border); display:flex; align-items:center; gap:12px;">
        <img id="gallery-creator-avatar" src="" style="width:40px; height:40px; border-radius:50%; object-fit:cover; border:2px solid var(--blue-primary);">
        <div>
          <h4 id="gallery-creator-name" style="font-size:0.9rem; font-weight:800; color:#fff;"></h4>
          <span style="font-size:0.75rem; color:var(--dark-text-muted);">Flat TV Exhibition</span>
        </div>
      </div>
      <div style="padding:1rem; border-bottom:1px solid var(--dark-border);">
        <h3 id="gallery-title" style="font-size:1rem; font-weight:800; color:#fff;"></h3>
        <p id="gallery-desc" style="font-size:0.8rem; color:var(--dark-text-muted); margin-top:4px;"></p>
        <div style="margin-top:10px;">
          <button class="btn-primary" style="background:var(--ig-blue); padding:5px 12px; font-size:0.75rem;" onclick="toggleLike(currentPostId, this)">
            ♥ Like (<span id="gallery-likes-count">0</span>)
          </button>
        </div>
      </div>
      <div class="comments-list" id="gallery-comments-list"></div>
      <form class="comment-form" onsubmit="return submitComment(this)">
        <input type="text" name="comment_text" placeholder="Write a critique or comment..." required>
        <button type="submit" class="btn-primary" style="background:var(--ig-blue); padding:6px 14px; font-size:0.75rem;">Send</button>
      </form>
    </div>
  </div>
</div>

<!-- MODAL 3: Creator Portfolio Modal -->
<div class="modal-backdrop" id="portfolio-modal" onclick="closeModal('portfolio-modal')">
  <div class="portfolio-modal-card" onclick="event.stopPropagation()">
    <button class="modal-close-btn" onclick="closeModal('portfolio-modal')">✕</button>
    <div class="portfolio-header" id="portfolio-header-container"></div>
    <div style="padding:0.75rem 2rem; border-bottom:1px solid var(--dark-border); display:flex; justify-content:space-between; align-items:center; background:#141418;">
      <div style="display:flex; gap:8px;" id="portfolio-tabs">
        <button class="cat-chip active" onclick="filterPortfolio('all', this)">All Media</button>
        <button class="cat-chip" onclick="filterPortfolio('short_video', this)">📱 Shorts</button>
        <button class="cat-chip" onclick="filterPortfolio('image', this)">📺 Photos</button>
        <button class="cat-chip" onclick="filterPortfolio('long_video', this)">🎬 Long Videos</button>
      </div>
      <span style="font-size:0.75rem; color:#a1a1aa;">Public viewers can view, like, and comment</span>
    </div>
    <div class="portfolio-media-container">
      <div class="portfolio-grid" id="portfolio-items-grid"></div>
    </div>
  </div>
</div>

<!-- MODAL 4: Member Direct Chat Modal -->
<div class="modal-backdrop" id="chat-modal" onclick="closeModal('chat-modal')">
  <div class="chat-modal-card" onclick="event.stopPropagation()">
    <button class="modal-close-btn" onclick="closeModal('chat-modal')">✕</button>
    <div class="chat-sidebar">
      <div class="chat-sidebar-head">
        <h3 style="font-size:1rem; font-weight:800; color:#fff;">💬 Member Messages</h3>
        <span style="font-size:0.75rem; color:var(--dark-text-muted);">Direct chat between verified media members</span>
      </div>
      <div class="chat-contacts-list" id="chat-contacts-list">
        <div style="padding:1.5rem; text-align:center; color:#a1a1aa; font-size:0.85rem;">Loading contacts...</div>
      </div>
    </div>
    <div class="chat-active-pane">
      <div class="chat-pane-head" id="chat-pane-head">
        <span style="color:#a1a1aa; font-size:0.85rem;">Select a member to begin chatting</span>
      </div>
      <div class="chat-messages-area" id="chat-messages-area"></div>
      <form class="chat-input-bar" id="chat-input-form" onsubmit="return submitChatMessage(event)">
        <input type="text" id="chat-input-text" class="form-control" placeholder="Write a direct message..." style="border-radius:20px;" autocomplete="off" required>
        <button type="submit" class="btn-primary" style="padding:8px 18px; border-radius:20px;">Send</button>
      </form>
    </div>
  </div>
</div>

<!-- MODAL 5: Public Sign-In Modal -->
<div class="modal-backdrop" id="public-login-modal" onclick="closeModal('public-login-modal')">
  <div class="form-modal-card" onclick="event.stopPropagation()">
    <button class="modal-close-btn" onclick="closeModal('public-login-modal')">✕</button>
    <h3 style="font-size:1.35rem; font-weight:800; margin-bottom:0.25rem;">Public Sign-in</h3>
    <p style="color:var(--text-muted); font-size:0.85rem; margin-bottom:1.5rem;">
      Public viewers only need to enter their name to like and comment on members' posts.
    </p>
    <form onsubmit="submitPublicLogin(event)">
      <div class="form-group">
        <label>Your Name</label>
        <input type="text" name="name" class="form-control" placeholder="e.g. Alex Rivera" required autofocus>
      </div>
      <button type="submit" class="btn-primary" style="width:100%; justify-content:center; padding:10px;">
        Join as Public Viewer
      </button>
    </form>
  </div>
</div>

<!-- MODAL 6: Member Login Modal -->
<div class="modal-backdrop" id="member-login-modal" onclick="closeModal('member-login-modal')">
  <div class="form-modal-card" onclick="event.stopPropagation()">
    <button class="modal-close-btn" onclick="closeModal('member-login-modal')">✕</button>
    <h3 style="font-size:1.35rem; font-weight:800; margin-bottom:0.25rem;">Media Member Login</h3>
    <p style="color:var(--text-muted); font-size:0.85rem; margin-bottom:1.5rem;">
      Log in to publish shorts, photography, and long cinematic videos.
    </p>
    <form onsubmit="submitMemberLogin(event)">
      <div class="form-group">
        <label>Username or Email</label>
        <input type="text" name="identifier" class="form-control" placeholder="elenavance or elena@lens.com" required>
      </div>
      <div class="form-group">
        <label>Password</label>
        <input type="password" name="password" class="form-control" placeholder="••••••••" required>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.25rem; font-size:0.8rem;">
        <a href="forgot-password.php" style="color:var(--rose-primary); text-decoration:none;">Forgot password?</a>
        <a href="#" onclick="closeModal('member-login-modal'); openModal('member-register-modal');" style="color:var(--ig-blue); text-decoration:none; font-weight:600;">Create account</a>
      </div>
      <button type="submit" class="btn-primary" style="width:100%; justify-content:center; padding:10px;">
        Sign In as Member
      </button>
    </form>
    <div style="margin-top:1.25rem; text-align:center; padding-top:1rem; border-top:1px solid var(--border-soft);">
      <a href="admin.php" style="color:var(--text-muted); font-size:0.75rem; text-decoration:none;">
        🛡️ Administrator Portal
      </a>
    </div>
  </div>
</div>

<!-- MODAL 7: Member Registration Modal -->
<div class="modal-backdrop" id="member-register-modal" onclick="closeModal('member-register-modal')">
  <div class="form-modal-card" onclick="event.stopPropagation()">
    <button class="modal-close-btn" onclick="closeModal('member-register-modal')">✕</button>
    <h3 style="font-size:1.35rem; font-weight:800; margin-bottom:0.25rem;">Join as Media Member</h3>
    <p style="color:var(--text-muted); font-size:0.85rem; margin-bottom:1.5rem;">
      Register your creator profile to upload videos, shorts, photos, and chat.
    </p>
    <form onsubmit="submitMemberRegister(event)">
      <div class="form-group">
        <label>Full Name</label>
        <input type="text" name="name" class="form-control" placeholder="Elena Vance" required>
      </div>
      <div class="form-group">
        <label>Username</label>
        <input type="text" name="username" class="form-control" placeholder="elenavance_lens" required>
      </div>
      <div class="form-group">
        <label>Email Address</label>
        <input type="email" name="email" class="form-control" placeholder="elena@lens.com" required>
      </div>
      <div class="form-group">
        <label>Password</label>
        <input type="password" name="password" class="form-control" placeholder="Minimum 6 characters" required>
      </div>
      <div class="form-group">
        <label>Creative Specialty (Optional)</label>
        <input type="text" name="specialty" class="form-control" placeholder="e.g. Wildlife Cinematographer">
      </div>
      <button type="submit" class="btn-primary" style="width:100%; justify-content:center; padding:10px;">
        Register Member Account
      </button>
    </form>
  </div>
</div>

<!-- MODAL 8: Publish Post Modal -->
<div class="modal-backdrop" id="create-post-modal" onclick="closeModal('create-post-modal')">
  <div class="form-modal-card" onclick="event.stopPropagation()">
    <button class="modal-close-btn" onclick="closeModal('create-post-modal')">✕</button>
    <h3 style="font-size:1.35rem; font-weight:800; margin-bottom:0.25rem;">Publish Media Content</h3>
    <p style="color:var(--text-muted); font-size:0.85rem; margin-bottom:1.5rem;">
      Publish an iPhone video short, Flat TV photo, or long cinema video.
    </p>
    <form onsubmit="submitCreatePost(event)">
      <div class="form-group">
        <label>Media Division Type</label>
        <select name="media_type" class="form-control" required>
          <option value="short_video">📱 iPhone Video Short (9:16 Auto-playing)</option>
          <option value="image">📺 Flat TV Photo (16:9 Cinema)</option>
          <option value="long_video">🎬 Long Video Cinema Feature</option>
        </select>
      </div>
      <div class="form-group">
        <label>Post Title</label>
        <input type="text" name="title" class="form-control" placeholder="Pacific Blue Swells — Drone Cinema" required>
      </div>
      <div class="form-group">
        <label>Category</label>
        <select name="category" class="form-control">
          <option value="Landscape">Landscape</option>
          <option value="Cinematic Reel">Cinematic Reel</option>
          <option value="Nature">Nature</option>
          <option value="Street">Street</option>
          <option value="Fashion">Fashion</option>
          <option value="Commercial">Commercial</option>
        </select>
      </div>
      <div class="form-group">
        <label>Direct Media URL (MP4 / JPG / PNG)</label>
        <input type="url" name="media_url" class="form-control" placeholder="https://...mp4 or image URL">
      </div>
      <div class="form-group">
        <label>Thumbnail URL (Optional)</label>
        <input type="url" name="thumbnail_url" class="form-control" placeholder="https://...jpg (for videos)">
      </div>
      <div class="form-group">
        <label>Description & Story</label>
        <textarea name="description" class="form-control" rows="3" placeholder="Tell viewers about this visual piece..."></textarea>
      </div>
      <button type="submit" class="btn-primary" style="width:100%; justify-content:center; padding:10px;">
        Publish to Platform
      </button>
    </form>
  </div>
</div>
