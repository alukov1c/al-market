(() => {
  const navigation = document.querySelector(".platform-nav");
  const firebaseOrigins = new Set(["https://a-lukovic.web.app", "https://a-lukovic.firebaseapp.com"]);
  const embeddedView = "al-platform";
  const referrerOrigin = document.referrer && new URL(document.referrer).origin;
  if (window.parent !== window &&
      (firebaseOrigins.has(referrerOrigin) ||
        new URLSearchParams(location.search).get(embeddedView) === "embedded")) {
    document.body.classList.add("platform-hosted");
    return;
  }

  const home = document.getElementById("platform-home");
  const toggle = document.getElementById("platform-nav-toggle");
  const links = document.getElementById("platform-nav-links");
  const content = document.getElementById("platform-content");
  const title = document.getElementById("platform-content-title");
  const source = document.getElementById("platform-content-source");
  const dashboard = document.getElementById("glavniDiv");
  const pages = new Map([...navigation.querySelectorAll("[data-platform-page]")]
    .map(link => [link.dataset.platformPage, link]));
  const preference = "al-platform-classic";
  const showLinkedPagesInFrame = false;
  let frame;
  let selectedPage;
  let classic = false;

  try {
    classic = localStorage.getItem(preference) === "true";
  } catch {
    // Prikaz ostaje dostupan i kada pregledač blokira lokalno skladište.
  }

  function setExpanded(expanded) {
    toggle.setAttribute("aria-expanded", String(expanded));
    const label = expanded ? "Skupi bočnu traku" : "Proširi bočnu traku";
    toggle.setAttribute("aria-label", label);
    toggle.title = label;
  }

  function showPlatformPage() {
    const requestedPage = new URLSearchParams(location.search).get("aplikacija");
    const requestedLink = pages.get(requestedPage);
    if (!showLinkedPagesInFrame && requestedLink && requestedPage !== "market") {
      location.replace(requestedLink.href);
      return;
    }
    const page = !classic && requestedLink ? requestedPage : "market";
    const embedded = page !== "market";

    document.body.classList.toggle("platform-modern", !classic);
    document.body.classList.toggle("platform-embedded", embedded);
    home.setAttribute("aria-pressed", String(classic));
    if (classic) setExpanded(false);

    if (page === selectedPage) return;
    selectedPage = page;
    content.hidden = !embedded;
    dashboard.inert = embedded;
    frame?.remove();

    for (const [id, link] of pages) {
      if (id === page) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }

    if (embedded) {
      const link = pages.get(page);
      title.textContent = link.getAttribute("aria-label");
      source.href = link.href;
      frame = document.createElement("iframe");
      frame.title = title.textContent;
      const frameUrl = new URL(link.href);
      if (firebaseOrigins.has(frameUrl.origin)) {
        frameUrl.searchParams.set(embeddedView, "embedded");
      }
      frame.src = frameUrl.href;
      content.append(frame);
    }
  }

  home.addEventListener("click", () => {
    classic = !classic;
    try {
      localStorage.setItem(preference, String(classic));
    } catch {
      // Izbor važi do zatvaranja ili osvežavanja stranice.
    }
    const url = new URL(location.href);
    if (classic) {
      url.searchParams.delete("aplikacija");
      url.hash = "";
      history.replaceState(null, "", url);
    }
    showPlatformPage();
    if (classic) {
      window.dispatchEvent(new Event("popstate"));
      window.scrollTo(0, 0);
    }
  });

  const mobileLayout = window.matchMedia("(max-width: 700px)");
  function positionToggle() {
    if (mobileLayout.matches) links.after(toggle);
    else links.before(toggle);
  }

  positionToggle();
  mobileLayout.addEventListener("change", positionToggle);

  toggle.addEventListener("click", () => {
    setExpanded(toggle.getAttribute("aria-expanded") !== "true");
  });

  navigation.addEventListener("keydown", event => {
    if (event.key !== "Escape" || toggle.getAttribute("aria-expanded") !== "true") return;
    setExpanded(false);
    toggle.focus();
  });

  navigation.addEventListener("click", event => {
    const link = event.target.closest("[data-platform-page]");
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const page = link.dataset.platformPage;
    if (!showLinkedPagesInFrame && page !== "market") return;
    event.preventDefault();
    if (page !== selectedPage) {
      const url = new URL(location.href);
      if (page === "market") url.searchParams.delete("aplikacija");
      else url.searchParams.set("aplikacija", page);
      url.hash = "";
      history.pushState(null, "", url);
      showPlatformPage();
      window.dispatchEvent(new Event("popstate"));
      window.scrollTo(0, 0);
    }
    if (links.contains(link)) toggle.focus({ preventScroll: true });
    setExpanded(false);
  });

  if (pages.has(new URLSearchParams(location.search).get("aplikacija"))) classic = false;
  window.addEventListener("popstate", showPlatformPage);
  showPlatformPage();
  navigation.hidden = false;
})();
