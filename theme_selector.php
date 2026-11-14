<?php
// ==========================================================
// ASYVMEDIA THEME SELECTOR  (additive include)
// ----------------------------------------------------------
// Rendered inside an existing header or settings area. It only adds
// markup driven by theme.js - no existing element is replaced and no
// existing handler is touched. Two presentation modes:
//
//   $asyvThemeUi = 'header'    icon button + drop-down panel (default)
//   $asyvThemeUi = 'settings'  the same controls laid out inline
//
// Icons are inline SVG, matching the rest of the interface.
// ==========================================================

$asyvThemeUi = (string)($asyvThemeUi ?? 'header');
$asyvThemeInline = ($asyvThemeUi === 'settings');

// Works even on a page that forgot the <head> boot: fall back to the session.
if (!isset($asyvThemeLoggedIn)) {
    $asyvThemeLogin = function_exists('getCurrentUser') ? getCurrentUser() : null;
    $asyvThemeLoggedIn = !empty($asyvThemeLogin['id']);
}

$asyvThemeSwatches = [
    'brand'   => ['#cc2366', 'Cinema Brand (as it is today)'],
    'sky'     => ['#38bdf8', 'Sky Blue'],
    'emerald' => ['#34d399', 'Emerald'],
    'amber'   => ['#f59e0b', 'Amber'],
    'rose'    => ['#f43f5e', 'Rose'],
    'violet'  => ['#a78bfa', 'Violet'],
];

$asyvThemeIcoSun = '<svg class="asyvth-ico" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
$asyvThemeIcoMoon = '<svg class="asyvth-ico" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
$asyvThemeIcoSys = '<svg class="asyvth-ico" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>';
$asyvThemeIcoCheck = '<svg class="asyvth-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
$asyvThemeIcoTrigger = '<svg class="asyvth-ico" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" stroke="none"/></svg>';
?>
<div class="asyvth-wrap<?php echo $asyvThemeInline ? ' asyvth-wrap-inline' : ''; ?>">
  <?php if (!$asyvThemeInline): ?>
    <button type="button" class="icon-button asyvth-trigger" data-asyvth-toggle aria-haspopup="true"
            title="Appearance: light, dark or follow your device" style="padding: 8px 10px;">
      <?php echo $asyvThemeIcoTrigger; ?>
      <span class="asyvth-dot" aria-hidden="true"></span>
    </button>
  <?php endif; ?>

  <div class="asyvth-panel<?php echo $asyvThemeInline ? ' asyvth-inline' : ''; ?>" role="group" aria-label="Theme settings">
    <?php if ($asyvThemeInline): ?>
      <div class="asyvth-head" style="padding-top: 0;">Appearance</div>
    <?php endif; ?>

    <div class="asyvth-opts">
      <button type="button" class="asyvth-opt" data-asyvth-mode="light" aria-pressed="false">
        <?php echo $asyvThemeIcoSun; ?>
        <span>Light<span class="asyvth-sub">Bright surfaces, dark text</span></span>
        <?php echo $asyvThemeIcoCheck; ?>
      </button>
      <button type="button" class="asyvth-opt" data-asyvth-mode="dark" aria-pressed="false">
        <?php echo $asyvThemeIcoMoon; ?>
        <span>Dark<span class="asyvth-sub">The classic ASYVMEDIA night studio</span></span>
        <?php echo $asyvThemeIcoCheck; ?>
      </button>
      <button type="button" class="asyvth-opt" data-asyvth-mode="system" aria-pressed="false">
        <?php echo $asyvThemeIcoSys; ?>
        <span>System<span class="asyvth-sub" data-asyvth-follows>Your device decides</span></span>
        <?php echo $asyvThemeIcoCheck; ?>
      </button>
    </div>

    <div class="asyvth-head">Accent</div>
    <div class="asyvth-swatches">
      <?php foreach ($asyvThemeSwatches as $key => $meta): ?>
        <button type="button" class="asyvth-swatch" data-asyvth-accent="<?php echo htmlspecialchars($key); ?>"
                title="<?php echo htmlspecialchars($meta[1]); ?>" aria-label="<?php echo htmlspecialchars($meta[1]); ?>"
                aria-pressed="false" style="background: <?php echo $meta[0]; ?>;"></button>
      <?php endforeach; ?>
    </div>

    <div class="asyvth-opts" style="margin-top: 8px;">
      <button type="button" class="asyvth-opt" data-asyvth-reset>
        <svg class="asyvth-ico" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
        <span>Use the default look</span>
      </button>
    </div>

    <p class="asyvth-note asyvth-status"><?php echo $asyvThemeLoggedIn ? 'Saved on this device and inside your account.' : 'Saved on this device - sign in to keep it everywhere.'; ?></p>
  </div>
</div>
