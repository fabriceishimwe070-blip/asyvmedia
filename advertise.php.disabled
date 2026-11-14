<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';

$currentUser = getCurrentUser();
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Advertise With ASYVMEDIA — Global Media Advertising Platform</title>
  <meta name="description" content="Reach hundreds of thousands of cinema viewers, creators, and visual storytellers. Fixed-rate $300/week advertising with country-specific payment methods.">
  <link rel="stylesheet" href="style.css">
  <style>
    .ad-wizard-container {
      max-width: 920px;
      margin: 36px auto;
      padding: 0 20px;
    }
    .ad-hero-banner {
      background: linear-gradient(135deg, rgba(240, 148, 51, 0.12) 0%, rgba(204, 35, 102, 0.2) 100%), #131520;
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: var(--radius-lg);
      padding: 36px;
      text-align: center;
      margin-bottom: 30px;
      box-shadow: var(--shadow-md);
    }
    .ad-rate-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: var(--ig-gradient);
      color: white;
      padding: 6px 18px;
      border-radius: 9999px;
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.5px;
      box-shadow: 0 4px 15px rgba(220, 39, 67, 0.4);
      margin-bottom: 14px;
    }
    .wizard-step-card {
      background: #131520;
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      padding: 30px;
      margin-bottom: 24px;
      box-shadow: var(--shadow-sm);
    }
    .wizard-step-title {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 18px;
      font-weight: 800;
      color: white;
      margin-bottom: 18px;
      padding-bottom: 12px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.05);
    }
    .step-number-circle {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: var(--ig-pink);
      color: white;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: 900;
    }
    .type-selector-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin-bottom: 20px;
    }
    .type-option-card {
      background: rgba(255, 255, 255, 0.02);
      border: 2px solid var(--border);
      border-radius: var(--radius-md);
      padding: 20px;
      cursor: pointer;
      transition: all 0.2s;
      text-align: center;
    }
    .type-option-card.selected {
      border-color: var(--ig-pink);
      background: rgba(204, 35, 102, 0.08);
    }
    .country-dropdown-wrapper {
      position: relative;
    }
    .country-search-field {
      width: 100%;
      background: var(--bg-input);
      border: 1px solid var(--border);
      color: white;
      padding: 12px 16px;
      border-radius: var(--radius-sm);
      font-size: 14px;
      outline: none;
    }
    .country-search-field:focus {
      border-color: var(--ig-pink);
    }
    .country-results-list {
      position: absolute;
      top: 100%;
      left: 0;
      right: 0;
      background: #181a26;
      border: 1px solid #2d3246;
      border-radius: var(--radius-sm);
      max-height: 220px;
      overflow-y: auto;
      z-index: 50;
      margin-top: 4px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.8);
      display: none;
    }
    .country-item {
      padding: 10px 16px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid rgba(255, 255, 255, 0.03);
      font-size: 13px;
    }
    .country-item:hover {
      background: rgba(204, 35, 102, 0.15);
      color: white;
    }
    .payment-methods-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 14px;
      margin-top: 14px;
    }
    .payment-method-card {
      background: rgba(255, 255, 255, 0.02);
      border: 1.5px solid var(--border);
      border-radius: var(--radius-md);
      padding: 14px 18px;
      cursor: pointer;
      transition: all 0.2s;
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .payment-method-card.selected {
      border-color: #10b981;
      background: rgba(16, 185, 129, 0.08);
    }
    .pricing-summary-box {
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      padding: 20px;
      margin: 20px 0;
    }
    .price-big-num {
      font-size: 38px;
      font-weight: 900;
      color: white;
      letter-spacing: -1px;
    }
  </style>
</head>
<body>

  <!-- Top Header -->
  <header class="yt-header">
    <div class="header-left">
      <a href="index.php" class="brand-badge">
        <div class="brand-logo-icon">📢</div>
        <div>
          <span class="brand-title">ASYVMEDIA</span>
          <span class="brand-region-tag">ADVERTISING PLATFORM</span>
        </div>
      </a>
    </div>

    <div class="header-right">
      <a href="advertisements.php" class="icon-button" style="color: #fbbf24;">📢 View Active Marketplace</a>
      <a href="advertiser_dashboard.php" class="icon-button">📊 My Campaigns Portal</a>
      <a href="index.php" class="icon-button">← Back to Feed</a>
      <?php if ($currentUser && $currentUser['role'] === 'admin'): ?>
        <a href="admin.php" class="icon-button" style="color: #fb7185;">🛡️ Admin Center</a>
      <?php endif; ?>
    </div>
  </header>

  <div class="ad-wizard-container">
    
    <!-- Hero Pitch -->
    <div class="ad-hero-banner">
      <div class="ad-rate-badge">💎 OFFICIAL PLATFORM RATE: $300 USD / 7-DAY WEEK</div>
      <h1 style="font-size: 28px; font-weight: 900; color: white; margin-bottom: 8px;">Promote Your Brand Across ASYVMEDIA</h1>
      <p style="font-size: 14px; color: var(--text-muted); max-width: 680px; margin: 0 auto;">
        Reach visual artists, high-definition cinema audiences, and vertical shorts viewers. Choose your duration, select your country and localized payment method (MTN Mobile Money, Airtel Money, Cards, or Bank Wire), and launch within minutes.
      </p>
    </div>

    <form id="adCampaignWizardForm" onsubmit="handleAdWizardSubmit(event)">

      <!-- STEP 1: ADVERTISER TYPE -->
      <div class="wizard-step-card">
        <div class="wizard-step-title">
          <div class="step-number-circle">1</div>
          <span>What are you advertising as?</span>
        </div>
        <div class="type-selector-grid">
          <div class="type-option-card selected" id="optTypePersonal" onclick="selectAdvertiserType('personal')">
            <div style="font-size: 32px; margin-bottom: 8px;">👤</div>
            <h3 style="font-size: 16px; font-weight: 800; color: white;">Personal Creator / Individual</h3>
            <p style="font-size: 12px; color: var(--text-dim); margin-top: 4px;">Promote your personal film, channel, music release, or exhibition.</p>
          </div>
          <div class="type-option-card" id="optTypeBusiness" onclick="selectAdvertiserType('business')">
            <div style="font-size: 32px; margin-bottom: 8px;">🏢</div>
            <h3 style="font-size: 16px; font-weight: 800; color: white;">Business / Organization</h3>
            <p style="font-size: 12px; color: var(--text-dim); margin-top: 4px;">Commercial corporate campaign, camera gear, agency, or consumer brand.</p>
          </div>
        </div>
        <input type="hidden" name="advertiser_type" id="inputAdvertiserType" value="personal">

        <div id="businessNameRow" style="display: none;" class="form-group">
          <label class="form-label">Business / Organization Registered Name</label>
          <input type="text" name="business_name" id="inputBusinessName" class="form-input" placeholder="e.g. Kigali Optics Media Group Ltd">
        </div>
      </div>

      <!-- STEP 2: COUNTRY SELECTION -->
      <div class="wizard-step-card">
        <div class="wizard-step-title">
          <div class="step-number-circle">2</div>
          <span>Select Your Country / Target Region</span>
        </div>
        <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 12px;">
          Type to search global countries (e.g. "Rwanda", "United States", "Kenya"). Localized payment options will load automatically.
        </p>

        <div class="country-dropdown-wrapper">
          <input type="text" id="countrySearchInput" class="country-search-field" placeholder="Type country name (e.g. Rwanda, United States, Kenya)..." autocomplete="off" oninput="filterCountries(this.value)">
          <input type="hidden" name="country_id" id="selectedCountryId" value="1">
          <div id="countryResultsDropdown" class="country-results-list"></div>
        </div>

        <div id="selectedCountryPill" style="margin-top: 10px; display: flex; align-items: center; gap: 8px;">
          <span style="font-size: 12px; color: var(--text-dim);">Selected Country:</span>
          <span id="countrySelectedLabel" style="font-size: 12px; font-weight: 800; color: var(--ig-pink); background: rgba(204, 35, 102, 0.1); padding: 3px 10px; border-radius: 6px;">
            🇷🇼 Rwanda (RWF)
          </span>
        </div>
      </div>

      <!-- STEP 3: COUNTRY-SPECIFIC PAYMENT METHODS -->
      <div class="wizard-step-card">
        <div class="wizard-step-title">
          <div class="step-number-circle">3</div>
          <span>Available Payment Methods for Selected Country</span>
        </div>
        <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 12px;">
          Select how you prefer to disburse the campaign funds. All payments are verified securely.
        </p>

        <div id="paymentMethodsContainer" class="payment-methods-grid">
          <div style="color: var(--text-dim); font-size: 12px;">Loading payment options...</div>
        </div>
        <input type="hidden" name="payment_method_code" id="selectedPaymentMethodCode" value="momo_rw">
      </div>

      <!-- STEP 4: ADVERTISEMENT DETAILS -->
      <div class="wizard-step-card">
        <div class="wizard-step-title">
          <div class="step-number-circle">4</div>
          <span>Campaign Information & Creative</span>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
          <div class="form-group">
            <label class="form-label">Contact / Advertiser Name</label>
            <input type="text" name="contact_name" class="form-input" value="<?php echo htmlspecialchars($currentUser['name'] ?? ''); ?>" placeholder="e.g. Jean Luc Habimana" required>
          </div>
          <div class="form-group">
            <label class="form-label">Email Address (For Invoices & Expiration Alerts)</label>
            <input type="email" name="email" class="form-input" value="<?php echo htmlspecialchars($currentUser['email'] ?? ''); ?>" placeholder="ads@brand.com" required>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
          <div class="form-group">
            <label class="form-label">Phone Number (For Payment Verification)</label>
            <input type="tel" name="phone" class="form-input" placeholder="+250 788 123 456" required>
          </div>
          <div class="form-group">
            <label class="form-label">Product / Service Name</label>
            <input type="text" name="product_name" class="form-input" placeholder="e.g. 4K Cinema Drone Filter Kit" required>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Advertisement Headline</label>
          <input type="text" name="campaign_title" class="form-input" placeholder="e.g. Master High-Resolution Aerial Cinematography in East Africa" required>
        </div>

        <div class="form-group">
          <label class="form-label">Campaign Description & Offer</label>
          <textarea name="campaign_description" class="form-textarea" rows="3" placeholder="Describe the value proposition, discount code, or service details..." required></textarea>
        </div>

        <div class="form-group">
          <label class="form-label">Destination Link / Website URL</label>
          <input type="url" name="destination_url" class="form-input" placeholder="https://yourbrand.com/special-offer" required>
        </div>

        <div class="form-group">
          <label class="form-label">Creative Banner / Poster File (JPG, PNG, WEBP, MP4)</label>
          <input type="file" name="creative_file" id="adCreativeFileInput" class="form-input" accept="image/*,video/*">
        </div>

        <div class="form-group">
          <label class="form-label">Or Direct Media Image / Video URL</label>
          <input type="url" name="image_url" class="form-input" placeholder="https://images.unsplash.com/... or MP4 video URL">
        </div>
      </div>

      <!-- STEP 5: DURATION & PRICING ENGINE ($300/WEEK) -->
      <div class="wizard-step-card">
        <div class="wizard-step-title">
          <div class="step-number-circle">5</div>
          <span>Select Campaign Duration ($300 / 7-Day Week)</span>
        </div>
        <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 16px;">
          Duration determines how long your ad is broadcast. The system automatically recalculates the verified server total.
        </p>

        <div class="form-group">
          <label class="form-label">Broadcast Duration</label>
          <select name="duration_weeks" id="selectDurationWeeks" class="form-select" onchange="recalculatePrice(this.value)">
            <option value="1">1 Week (7 Days) — $300 USD</option>
            <option value="2">2 Weeks (14 Days) — $600 USD</option>
            <option value="3">3 Weeks (21 Days) — $900 USD</option>
            <option value="4">4 Weeks (28 Days) — $1,200 USD</option>
            <option value="8">8 Weeks (56 Days) — $2,400 USD</option>
            <option value="12">12 Weeks (Quarterly) — $3,600 USD</option>
            <option value="26">26 Weeks (Half-Year) — $7,800 USD</option>
            <option value="52">52 Weeks (Full Year) — $15,600 USD</option>
          </select>
        </div>

        <div class="pricing-summary-box">
          <div style="display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 14px;">
            <div>
              <div style="font-size: 11px; font-weight: 800; color: var(--ig-pink); text-transform: uppercase;">Total Campaign Investment</div>
              <div class="price-big-num" id="displayTotalPrice">$300 USD</div>
              <div style="font-size: 12px; color: var(--text-dim);" id="displayPriceBreakdown">1 Week × $300 / week = $300.00 USD</div>
            </div>
            <div style="text-align: right; font-size: 12px; color: #10b981; font-weight: 700;">
              ✔ Verified Server Rate Guarantee<br>
              <span style="font-size: 11px; color: var(--text-dim); font-weight: normal;">No hidden placement fees</span>
            </div>
          </div>
        </div>

        <button type="submit" id="btnSubmitAd" class="btn-ig-gradient" style="width: 100%; justify-content: center; padding: 14px; font-size: 15px;">
          Lock In Campaign & Proceed to Payment
        </button>
      </div>

    </form>
  </div>

  <script>
    let allCountries = [];
    let selectedCountry = null;

    function selectAdvertiserType(type) {
      document.getElementById('inputAdvertiserType').value = type;
      document.getElementById('optTypePersonal').classList.toggle('selected', type === 'personal');
      document.getElementById('optTypeBusiness').classList.toggle('selected', type === 'business');
      document.getElementById('businessNameRow').style.display = (type === 'business') ? 'block' : 'none';
    }

    async function loadCountries() {
      try {
        const res = await fetch('api.php?action=get_countries');
        const data = await res.json();
        allCountries = data.countries || [];
        if (allCountries.length > 0) {
          selectCountry(allCountries[0]);
        }
      } catch (err) {
        console.error('Failed to load countries', err);
      }
    }

    function filterCountries(query) {
      const dropdown = document.getElementById('countryResultsDropdown');
      if (!query || query.trim().length === 0) {
        dropdown.style.display = 'none';
        return;
      }
      const q = query.toLowerCase();
      const matches = allCountries.filter(c => 
        (c.country_name && c.country_name.toLowerCase().includes(q)) || 
        (c.iso_alpha2 && c.iso_alpha2.toLowerCase().includes(q)) || 
        (c.currency_code && c.currency_code.toLowerCase().includes(q))
      );

      if (matches.length === 0) {
        dropdown.innerHTML = `<div style="padding: 12px; color: var(--text-dim); font-size: 12px;">No countries matching "${escapeHtml(query)}"</div>`;
      } else {
        dropdown.innerHTML = matches.map(c => `
          <div class="country-item" onclick='selectCountry(${JSON.stringify(c)})'>
            <span style="font-weight: 700; color: white;">${escapeHtml(c.country_name)} (${escapeHtml(c.iso_alpha2 || '')})</span>
            <span style="color: var(--text-dim); font-size: 11px;">${escapeHtml(c.currency_code || '')} &bull; ${escapeHtml(c.calling_code || '')}</span>
          </div>
        `).join('');
      }
      dropdown.style.display = 'block';
    }

    async function selectCountry(c) {
      selectedCountry = c;
      document.getElementById('selectedCountryId').value = c.id;
      document.getElementById('countrySearchInput').value = c.country_name;
      document.getElementById('countryResultsDropdown').style.display = 'none';
      document.getElementById('countrySelectedLabel').innerText = `${c.country_name} (${c.currency_code || 'USD'} • ${c.calling_code || '+1'})`;

      loadCountryPaymentMethods(c.id);
    }

    async function loadCountryPaymentMethods(countryId) {
      const container = document.getElementById('paymentMethodsContainer');
      container.innerHTML = `<div style="color: var(--text-dim); font-size: 12px;">Loading payment options...</div>`;

      try {
        const res = await fetch(`api.php?action=get_country_payment_methods&country_id=${countryId}`);
        const data = await res.json();
        const methods = data.methods || [];

        if (methods.length === 0) {
          container.innerHTML = `<div style="color: var(--text-dim); font-size: 12px;">Credit / Debit Card & Bank Transfer available.</div>`;
          return;
        }

        container.innerHTML = methods.map((m, idx) => `
          <div class="payment-method-card ${idx === 0 ? 'selected' : ''}" onclick="selectPaymentMethod('${m.method_code}', this)">
            <span style="font-size: 24px;">${m.icon_emoji || '💳'}</span>
            <div>
              <div style="font-size: 13px; font-weight: 700; color: white;">${escapeHtml(m.method_label)}</div>
              <div style="font-size: 10px; color: var(--text-dim);">${escapeHtml(m.instructions || '')}</div>
            </div>
          </div>
        `).join('');

        if (methods[0]) {
          document.getElementById('selectedPaymentMethodCode').value = methods[0].method_code;
        }
      } catch (err) {
        container.innerHTML = `<div style="color: #fca5a5; font-size: 12px;">Error loading methods.</div>`;
      }
    }

    function selectPaymentMethod(code, cardEl) {
      document.getElementById('selectedPaymentMethodCode').value = code;
      document.querySelectorAll('.payment-method-card').forEach(c => c.classList.remove('selected'));
      cardEl.classList.add('selected');
    }

    async function recalculatePrice(weeks) {
      try {
        const res = await fetch(`api.php?action=calculate_ad_price&weeks=${weeks}`);
        const data = await res.json();
        document.getElementById('displayTotalPrice').innerText = `$${Number(data.total_amount).toLocaleString()} USD`;
        document.getElementById('displayPriceBreakdown').innerText = data.breakdown_label;
      } catch (err) {
        console.error(err);
      }
    }

    async function handleAdWizardSubmit(e) {
      e.preventDefault();

      const btn = document.getElementById('btnSubmitAd');
      btn.disabled = true;
      btn.innerText = 'Creating Campaign & Registering...';

      const form = document.getElementById('adCampaignWizardForm');
      const fd = new FormData(form);

      try {
        const res = await fetch('api.php?action=create_ad_campaign', { method: 'POST', body: fd });
        const data = await res.json();
        if (data.success) {
          const campaignId = data.campaign_id;
          const confirmPayment = confirm(
            `Campaign #${campaignId} successfully registered!\n\nTotal Due: $${data.total_amount} USD (${data.duration_weeks} week duration).\n\nProcess and verify payment now via ${data.payment_method_code}?`
          );

          if (confirmPayment) {
            btn.innerText = 'Verifying Payment with Provider...';
            const payFd = new FormData();
            payFd.append('campaign_id', campaignId);
            payFd.append('transaction_ref', data.transaction_ref);

            const payRes = await fetch('api.php?action=process_ad_payment', { method: 'POST', body: payFd });
            const payData = await payRes.json();
            if (payData.success) {
              alert(`🎉 Success! ${payData.message}\nReceipt: ${payData.receipt_number}`);
              window.location.href = 'advertisements.php';
            } else {
              alert(payData.error || 'Payment failed.');
              window.location.href = 'advertiser_dashboard.php';
            }
          } else {
            window.location.href = 'advertiser_dashboard.php';
          }
        } else {
          alert(data.error || 'Failed to create campaign.');
        }
      } catch (err) {
        alert('Network error submitting campaign.');
      } finally {
        btn.disabled = false;
        btn.innerText = 'Lock In Campaign & Proceed to Payment';
      }
    }

    function escapeHtml(str) {
      if (!str) return '';
      return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    document.addEventListener('DOMContentLoaded', () => {
      loadCountries();
      document.addEventListener('click', (e) => {
        if (!e.target.closest('.country-dropdown-wrapper')) {
          const d = document.getElementById('countryResultsDropdown');
          if (d) d.style.display = 'none';
        }
      });
    });
  </script>
</body>
</html>
