const SUPABASE_URL = "https://tyzvxrlimbhmvmjenjxy.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_BdJd1R8Pkbggf5X_oOZL3w_DgoDyhNH";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

// Share the existing connection with history.js.
window.trainerDb = supabaseClient;

let authMode = "login";
let isLoggedIn = false;


// ========================================
// AUTHENTICATION MODAL
// ========================================

function injectAuthModal() {
  if (document.getElementById("signinModal")) return;

  const modalHtml = `
    <div
      id="signinModal"
      class="modal"
      aria-hidden="true"
      style="display:none"
    >
      <div
        class="modal-content"
        role="dialog"
        aria-modal="true"
        aria-labelledby="authTitle"
      >

        <div class="modal-top">

          <h2 id="authTitle">Sign In</h2>

          <button
            class="close"
            type="button"
            id="closeSignInBtn"
            aria-label="Close"
          >
            ×
          </button>

        </div>

        <input
          id="authUsername"
          type="email"
          placeholder="Email"
          aria-label="Email"
          class="signin-input"
          autocomplete="username"
          autocapitalize="none"
        >

        <input
          id="authPassword"
          type="password"
          placeholder="Password"
          aria-label="Password"
          class="signin-input"
          autocomplete="current-password"
        >

        <label class="show-password-row">

          <input
            type="checkbox"
            id="showPasswordToggle"
          >

          <span>Show password</span>

        </label>

        <div
          id="authError"
          class="auth-error"
          role="status"
        ></div>

        <button
          class="signin-btn"
          id="authSubmitBtn"
          type="button"
        >
          Sign In
        </button>

        <button
          class="link-btn"
          id="toggleAuthModeBtn"
          type="button"
        >
          Don’t have an account? Create one
        </button>

      </div>
    </div>
  `;

  document.body.insertAdjacentHTML(
    "beforeend",
    modalHtml
  );
}


// ========================================
// ACCOUNT DISPLAY
// ========================================

function closeAccountDropdown() {
  const dropdown = document.getElementById(
    "accountDropdown"
  );

  if (dropdown) {
    dropdown.classList.remove("open");
  }
}

function updateAccount(user) {
  isLoggedIn = Boolean(user);

  const link = document.getElementById(
    "signInLink"
  );

  if (link) {
    link.textContent =
      user?.user_metadata?.username ||
      user?.email ||
      "Sign In";
  }

  if (!user) {
    closeAccountDropdown();
  }
}


// ========================================
// ERROR AND SUCCESS MESSAGES
// ========================================

function showAuthError(message, success = false) {
  const box = document.getElementById("authError");

  if (!box) return;

  box.textContent = message;

  box.style.display = message
    ? "block"
    : "none";

  if (success) {
    box.style.color = "#095540";
    box.style.background = "#e9f4ef";
    box.style.borderColor = "#9acaba";
  } else {
    box.style.color = "#922828";
    box.style.background = "#fff0ef";
    box.style.borderColor = "#edb5b5";
  }
}

function clearAuthError() {
  showAuthError("");
}


// ========================================
// SIGN-IN AND SIGN-UP INTERFACE
// ========================================

function syncAuthUI() {
  const title = document.getElementById(
    "authTitle"
  );

  const btn = document.getElementById(
    "authSubmitBtn"
  );

  const toggleBtn = document.getElementById(
    "toggleAuthModeBtn"
  );

  const pass = document.getElementById(
    "authPassword"
  );

  if (!title || !btn || !toggleBtn || !pass) {
    return;
  }

  if (authMode === "login") {
    title.textContent = "Sign In";

    btn.textContent = "Sign In";

    toggleBtn.textContent =
      "Don’t have an account? Create one";

    pass.autocomplete = "current-password";

  } else {
    title.textContent = "Create Account";

    btn.textContent = "Create Account";

    toggleBtn.textContent =
      "Already have an account? Sign in";

    pass.autocomplete = "new-password";
  }
}


// ========================================
// OPEN SIGN-IN MODAL
// ========================================

function openSignIn(event) {
  if (event) {
    event.preventDefault();
  }

  const modal = document.getElementById(
    "signinModal"
  );

  if (!modal) return;

  modal.style.display = "block";

  modal.setAttribute("aria-hidden", "false");

  clearAuthError();

  syncAuthUI();

  const input = document.getElementById(
    "authUsername"
  );

  if (input) {
    input.focus();
  }
}


// ========================================
// CLOSE SIGN-IN MODAL
// ========================================

function closeSignIn() {
  const modal = document.getElementById(
    "signinModal"
  );

  if (!modal) return;

  modal.style.display = "none";

  modal.setAttribute("aria-hidden", "true");

  const toggle = document.getElementById(
    "showPasswordToggle"
  );

  const pass = document.getElementById(
    "authPassword"
  );

  if (toggle) {
    toggle.checked = false;
  }

  if (pass) {
    pass.type = "password";
    pass.value = "";
  }
}


// ========================================
// ACCOUNT DROPDOWN
// ========================================

function handleAccountClick(event) {
  event.preventDefault();

  if (!isLoggedIn) {
    openSignIn();
    return;
  }

  const dropdown = document.getElementById(
    "accountDropdown"
  );

  if (dropdown) {
    dropdown.classList.toggle("open");
  }
}


// ========================================
// MY STATS
// ========================================

function goToStats() {
  window.location.href = "my-stats.html";
}


// ========================================
// LOG OUT
// ========================================

async function logOut() {
  try {
    const { error } =
      await supabaseClient.auth.signOut();

    if (error) {
      throw error;
    }

    updateAccount(null);

    closeAccountDropdown();

  } catch (error) {
    console.error("Sign out failed:", error);

    window.alert(
      "Sign out failed. " + error.message
    );
  }
}


// ========================================
// SIGN IN OR CREATE ACCOUNT
// ========================================

async function authSubmit() {
  const submit = document.getElementById(
    "authSubmitBtn"
  );

  const toggle = document.getElementById(
    "toggleAuthModeBtn"
  );

  // Prevent duplicate authentication requests.

  if (submit.disabled) return;

  const email = document.getElementById(
    "authUsername"
  ).value.trim();

  const password = document.getElementById(
    "authPassword"
  ).value;

  if (!email || !password) {
    showAuthError(
      "Please enter an email and password."
    );

    return;
  }

  clearAuthError();

  submit.disabled = true;

  toggle.disabled = true;

  try {
    let response;

    if (authMode === "login") {

      response =
        await supabaseClient.auth.signInWithPassword({
          email: email,
          password: password
        });

    } else {

      response =
        await supabaseClient.auth.signUp({
          email: email,
          password: password
        });

    }

    if (response.error) {
      throw response.error;
    }

    const session = response.data?.session;

    // Use the session returned directly by Supabase.

    if (session) {
      updateAccount(session.user);

      closeSignIn();

      closeAccountDropdown();

      return;
    }

    // Handle accounts requiring email confirmation.

    if (authMode === "signup") {
      showAuthError(
        "Account created. Check your email for a confirmation link.",
        true
      );

      return;
    }

    showAuthError(
      "Sign-in returned no session. Please try again."
    );

  } catch (error) {
    const message =
      error?.message ||
      "Authentication request failed.";

    // Identify connection-related errors.

    if (
      /load failed|failed to fetch|networkerror/i.test(
        message
      )
    ) {
      const hostname =
        new URL(SUPABASE_URL).hostname;

      const action = authMode === "login"
        ? "sign-in"
        : "sign-up";

      showAuthError(
        "Could not reach " +
        hostname +
        " during " +
        action +
        ". " +
        message
      );

    } else {
      showAuthError(message);
    }

  } finally {
    submit.disabled = false;

    toggle.disabled = false;
  }
}


// ========================================
// INITIALIZE AUTHENTICATION INTERFACE
// ========================================

function initAuthUI() {
  const signInLink = document.getElementById(
    "signInLink"
  );

  // Pages without a sign-in button can still
  // access Supabase through window.trainerDb.

  if (!signInLink) return;

  injectAuthModal();

  const closeBtn = document.getElementById(
    "closeSignInBtn"
  );

  const toggleModeBtn = document.getElementById(
    "toggleAuthModeBtn"
  );

  const submitBtn = document.getElementById(
    "authSubmitBtn"
  );

  const showPasswordToggle = document.getElementById(
    "showPasswordToggle"
  );

  const authPassword = document.getElementById(
    "authPassword"
  );


  // Sign-in link.

  signInLink.addEventListener(
    "click",
    handleAccountClick
  );


  // Close modal.

  if (closeBtn) {
    closeBtn.addEventListener(
      "click",
      closeSignIn
    );
  }


  // Toggle between login and registration.

  if (toggleModeBtn) {
    toggleModeBtn.addEventListener("click", () => {
      authMode = authMode === "login"
        ? "signup"
        : "login";

      clearAuthError();

      syncAuthUI();
    });
  }


  // Submit authentication.

  if (submitBtn) {
    submitBtn.addEventListener(
      "click",
      authSubmit
    );
  }


  // Show or hide password.

  if (showPasswordToggle && authPassword) {
    showPasswordToggle.addEventListener(
      "change",
      () => {
        authPassword.type =
          showPasswordToggle.checked
            ? "text"
            : "password";
      }
    );
  }


  // Allow Enter to submit.

  ["authUsername", "authPassword"].forEach(id => {
    const element = document.getElementById(id);

    if (!element) return;

    element.addEventListener("keydown", event => {
      if (
        event.key === "Enter" &&
        !event.isComposing
      ) {
        event.preventDefault();

        authSubmit();
      }
    });
  });


  // My Stats buttons.

  document.querySelectorAll(
    "[data-account-action='stats']"
  ).forEach(button => {
    button.addEventListener(
      "click",
      goToStats
    );
  });


  // Logout buttons.

  document.querySelectorAll(
    "[data-account-action='logout']"
  ).forEach(button => {
    button.addEventListener(
      "click",
      logOut
    );
  });


  // Close the modal or dropdown when clicking outside.

  window.addEventListener("click", event => {
    const modal = document.getElementById(
      "signinModal"
    );

    const wrap = document.querySelector(
      ".account-menu-wrap"
    );

    if (event.target === modal) {
      closeSignIn();
    }

    if (wrap && !wrap.contains(event.target)) {
      closeAccountDropdown();
    }
  });


  // Initialize the modal.

  syncAuthUI();


  // Restore existing authentication and listen
  // for subsequent login and logout events.

  supabaseClient.auth.onAuthStateChange(
    (event, session) => {
      updateAccount(session?.user);
    }
  );
}


// ========================================
// START
// ========================================

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    initAuthUI,
    { once: true }
  );
} else {
  initAuthUI();
}
