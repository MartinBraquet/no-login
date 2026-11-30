/**
 * @jest-environment jsdom
 * */

import {checkForLogins, getAttributes, getOverlayRoot, getInstagramRedirectTarget, isInstagramPostLink, onInstagramClick, onTwitterClick, onTwitterKeydown, getTwitterOriginalImageUrl, getThreadsLoginDialogs, getThreadsDialogCloseButton} from '../src/core.js';
import {expect} from 'expect';
import {JSDOM} from "jsdom";
import {Dictionary} from "./mocked";


describe("First Tests", function () {

    beforeEach(() => {
        const dom = new JSDOM("<!doctype html><html><body></body></html>", {
            url: "http://www.facebook.com",
        });
        global.window = dom.window;
        global.document = dom.window.document;
        // Node >= 21 exposes a getter-only `navigator` global, so it can't be assigned directly.
        Object.defineProperty(global, 'navigator', {
            value: dom.window.navigator,
            configurable: true,
            writable: true,
        });
        global.localStorage = dom.window.localStorage;
        global.sessionStorage = dom.window.sessionStorage;
        global.browser = {
            storage: {
                local: new Dictionary()
            },
            runtime: {
                sendMessage: function (data, callback) {
                    if (data.message === "is_active_tab") {
                        callback({isActiveTab: true});
                    }
                }
            }
        };
    });

    afterEach(() => {
        global.window.close();
        delete global.window;
        delete global.document;
        delete global.navigator;
        delete global.localStorage;
        delete global.sessionStorage;
    });

    it("getAttributes", function () {
        let elem = document.createElement('div');
        elem.setAttribute('aria-label', "about-us");
        expect(getAttributes(elem)).toBe("{\"aria-label\":\"about-us\"}");
    });

    it("facebook - click close button", async function () {
        let htmlString = `
        <div role="dialog">
            <div>
                <div id="closeButton" aria-label="Close" role="button" tabIndex="0">
                    <i data-visualcompletion="css-img"  style="background-image: url(https://)"></i>
                    <div role="none" data-visualcompletion="ignore" style="inset: 0px;"></div>
                </div>
            </div>
            <div>
                <form action="https://www.facebook.com/login/device-based/regular/login/?login_attempt=1" id="login_popup_cta_form" method="POST" noValidate=""></form>
            </div>
        </div>
        `;
        const parser = new window.DOMParser();
        const doc = parser.parseFromString(htmlString, 'text/html');
        let closeButton = doc.getElementById('closeButton');
        let clicked = false;
        closeButton.addEventListener('click', function() {
            console.log('Close button clicked');
            clicked = true;
        });
        document.body.appendChild(doc.body.firstChild);
        await checkForLogins();
        expect(clicked).toBe(true);
    });
});

describe("Facebook post page (issue #9)", function () {
    // Same setup as above but with a DOM that mimics facebook.com/<page>/posts/<id>: the post itself is
    // shown in a first dialog, the login dialog comes second, and both live inside the React mount root.
    beforeEach(() => {
        const dom = new JSDOM("<!doctype html><html><body></body></html>", {url: "http://www.facebook.com"});
        global.window = dom.window;
        global.document = dom.window.document;
        Object.defineProperty(global, 'navigator', {value: dom.window.navigator, configurable: true, writable: true});
        global.browser = {
            storage: {local: new Dictionary()},
            runtime: {
                sendMessage: function (data, callback) {
                    if (data.message === "is_active_tab") callback({isActiveTab: true});
                }
            }
        };
    });

    afterEach(() => {
        global.window.close();
        delete global.window;
        delete global.document;
        delete global.navigator;
    });

    function postPage(withCloseButton) {
        const closeButton = withCloseButton ? `
            <div id="loginClose" aria-label="Close" role="button" tabindex="0">
                <i data-visualcompletion="css-img" style="background-image: url(https://)"></i>
            </div>` : '';
        return `
        <div id="mount_0_0_a">
            <div><div>
                <div role="banner"><span>facebook</span></div>
                <div id="scrollview">
                    <div role="dialog" aria-labelledby="post-title">
                        <div id="postClose" aria-label="Close" role="button"><i data-visualcompletion="css-img"></i></div>
                        <h2 id="post-title">Post by Movies For You</h2>
                        <div role="main">Lots of post content and comments</div>
                    </div>
                </div>
                <div class="__fb-light-mode layer">
                    <div id="layer-scrollview">
                        <div>
                            <div class="overlay">
                                <div>
                                    <div role="dialog" id="loginDialog">
                                        ${closeButton}
                                        <h2>See more on Facebook</h2>
                                        <form id="login_popup_cta_form" action="https://www.facebook.com/login/"></form>
                                    </div>
                                </div>
                            </div>
                            <div class="backdrop"></div>
                            <div></div>
                        </div>
                    </div>
                </div>
            </div></div>
        </div>`;
    }

    function load(htmlString) {
        const doc = new window.DOMParser().parseFromString(htmlString, 'text/html');
        while (doc.body.firstChild) document.body.appendChild(doc.body.firstChild);
    }

    it("clicks the close button of the login dialog, not of the post dialog", async function () {
        load(postPage(true));
        let clicked = [];
        for (let id of ['postClose', 'loginClose']) {
            document.getElementById(id).addEventListener('click', () => clicked.push(id));
        }
        await checkForLogins();
        expect(clicked).toEqual(['loginClose']);
        expect(document.getElementById('mount_0_0_a')).not.toBeNull();
        expect(document.querySelector('[role="main"]')).not.toBeNull();
    });

    it("removes only the login overlay when the dialog has no close button", async function () {
        load(postPage(false));
        await checkForLogins();
        expect(document.getElementById('login_popup_cta_form')).toBeNull();
        expect(document.querySelector('.layer')).toBeNull();
        expect(document.getElementById('mount_0_0_a')).not.toBeNull();
        expect(document.querySelector('[role="banner"]')).not.toBeNull();
        expect(document.querySelector('[role="main"]').textContent).toBe('Lots of post content and comments');
    });

    it("getOverlayRoot stops below ancestors that hold page content", function () {
        load(postPage(false));
        const dialog = document.getElementById('loginDialog');
        expect(getOverlayRoot(dialog).className).toBe('__fb-light-mode layer');
    });

    it("getOverlayRoot climbs to the body child when nothing else is on the page", function () {
        load('<div id="wrapper"><div><div role="dialog" id="d"><form id="loginForm"></form></div></div></div>');
        expect(getOverlayRoot(document.getElementById('d')).id).toBe('wrapper');
    });
});

describe("Instagram login redirect", function () {
    it("rebuilds the target url from the next parameter", function () {
        expect(getInstagramRedirectTarget("https://www.instagram.com/accounts/login/?next=%2Fnature_org%2F&source=omni_redirect"))
            .toBe("https://www.instagram.com/nature_org/");
        expect(getInstagramRedirectTarget("https://www.instagram.com/accounts/login/?next=%2Fp%2FC1a2b3%2F%3Fimg_index%3D1&source=omni_redirect"))
            .toBe("https://www.instagram.com/p/C1a2b3/");
        expect(getInstagramRedirectTarget("https://www.instagram.com/accounts/login/?next=https%3A%2F%2Fevil.example%2F")).toBeNull();
        expect(getInstagramRedirectTarget("https://www.instagram.com/accounts/login/")).toBeNull();
        expect(getInstagramRedirectTarget("https://www.instagram.com/accounts/login/?next=%2F")).toBeNull();
    });
});

describe("Instagram post links", function () {
    function anchor(href) {
        const a = new JSDOM("<!doctype html><html><body></body></html>").window.document.createElement('a');
        a.setAttribute('href', href);
        return a;
    }

    it("recognises post and reel links, including the profile-prefixed grid links", function () {
        for (let href of ['/p/DczC0LriUPB/', '/nature_org/p/DczC0LriUPB/', '/reel/C1a2b3/', '/nature_org/reels/C1a2b3/',
            'https://www.instagram.com/nature_org/p/DczC0LriUPB/?img_index=1']) {
            expect(isInstagramPostLink(anchor(href))).toBe(true);
        }
        for (let href of ['/nature_org/', '/explore/', '/accounts/login/', 'https://example.com/p/abc/', '/p/']) {
            expect(isInstagramPostLink(anchor(href))).toBe(false);
        }
        expect(isInstagramPostLink(null)).toBe(false);
    });

    it("turns a plain left click on a post link into a same-tab navigation", function () {
        const dom = new JSDOM('<!doctype html><html><body><a id="post" href="/nature_org/p/DczC0LriUPB/"><img id="img"></a><a id="profile" href="/nature_org/">x</a></body></html>',
            {url: "https://www.instagram.com/nature_org/"});
        const w = dom.window;
        global.window = w;
        let assigned = [];
        let appHandled = [];
        w.document.body.addEventListener('click', e => { appHandled.push(e.target.id); e.preventDefault(); });

        w.document.addEventListener('click', e => onInstagramClick(e, url => assigned.push(url)), true);
        w.document.getElementById('img').dispatchEvent(new w.MouseEvent('click', {bubbles: true, cancelable: true, button: 0}));
        expect(assigned).toEqual(['https://www.instagram.com/nature_org/p/DczC0LriUPB/']);
        expect(appHandled).toEqual([]);

        // Modified clicks and clicks on other links are left to the page / browser
        w.document.getElementById('img').dispatchEvent(new w.MouseEvent('click', {bubbles: true, cancelable: true, button: 0, ctrlKey: true}));
        w.document.getElementById('profile').dispatchEvent(new w.MouseEvent('click', {bubbles: true, cancelable: true, button: 0}));
        expect(assigned.length).toBe(1);
        expect(appHandled).toEqual(['img', 'profile']);
        delete global.window;
    });
});

describe("X / Twitter", function () {
    beforeEach(() => {
        const dom = new JSDOM("<!doctype html><html><body></body></html>", {url: "https://x.com/nature_org"});
        global.window = dom.window;
        global.document = dom.window.document;
        Object.defineProperty(global, 'navigator', {value: dom.window.navigator, configurable: true, writable: true});
        global.browser = {
            storage: {local: new Dictionary()},
            runtime: {
                sendMessage: function (data, callback) {
                    if (data.message === "is_active_tab") callback({isActiveTab: true});
                }
            }
        };
    });

    afterEach(() => {
        global.window.close();
        delete global.window;
        delete global.document;
        delete global.navigator;
    });

    function load(htmlString) {
        const doc = new window.DOMParser().parseFromString(htmlString, 'text/html');
        while (doc.body.firstChild) document.body.appendChild(doc.body.firstChild);
    }

    it("builds the original-size image url", function () {
        expect(getTwitterOriginalImageUrl("https://pbs.twimg.com/media/HTJChBDWIAADPjX?format=webp&name=large"))
            .toBe("https://pbs.twimg.com/media/HTJChBDWIAADPjX?format=jpg&name=orig");
    });

    it("opens a lightbox on image click instead of letting the page open its login card", function () {
        load('<article><img id="photo" src="https://pbs.twimg.com/media/ABC?format=webp&name=large"></article>' +
            '<img id="avatar" src="https://pbs.twimg.com/profile_images/1/x.jpg">');
        let pageHandled = [];
        document.body.addEventListener('click', e => pageHandled.push(e.target.id));
        document.addEventListener('click', onTwitterClick, true);
        document.addEventListener('keydown', onTwitterKeydown, true);

        document.getElementById('avatar').dispatchEvent(new window.MouseEvent('click', {bubbles: true, cancelable: true, button: 0}));
        expect(document.getElementById('no-login-addon-lightbox')).toBeNull();
        expect(pageHandled).toEqual(['avatar']);

        document.getElementById('photo').dispatchEvent(new window.MouseEvent('click', {bubbles: true, cancelable: true, button: 0}));
        const lightbox = document.getElementById('no-login-addon-lightbox');
        expect(lightbox).not.toBeNull();
        expect(lightbox.querySelector('img').src).toBe("https://pbs.twimg.com/media/ABC?format=jpg&name=orig");
        lightbox.querySelector('img').dispatchEvent(new window.Event('error'));
        expect(lightbox.querySelector('img').src).toBe("https://pbs.twimg.com/media/ABC?format=webp&name=large");
        expect(pageHandled).toEqual(['avatar']);

        document.dispatchEvent(new window.KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
        expect(document.getElementById('no-login-addon-lightbox')).toBeNull();

        document.getElementById('photo').dispatchEvent(new window.MouseEvent('click', {bubbles: true, cancelable: true, button: 0}));
        document.querySelector('#no-login-addon-lightbox img').dispatchEvent(new window.MouseEvent('click', {bubbles: true, cancelable: true, button: 0}));
        expect(document.getElementById('no-login-addon-lightbox')).toBeNull();
        expect(pageHandled).toEqual(['avatar']);
    });

    it("opens the post page when the body of a post is clicked", function () {
        load(`<div data-href="/nature_org/status/2102842776207475072" role="link">
                <article><span id="text">Public lands are where</span>
                    <a id="hashtag" href="/hashtag/Nature">#Nature</a>
                    <button id="like" aria-label="Like"></button>
                </article></div>`);
        let pageHandled = [], navigated = [];
        document.body.addEventListener('click', e => { pageHandled.push(e.target.id); e.preventDefault(); });
        document.addEventListener('click', e => onTwitterClick(e, url => navigated.push(url)), true);
        const click = id => document.getElementById(id).dispatchEvent(new window.MouseEvent('click', {bubbles: true, cancelable: true, button: 0}));

        click('text');
        expect(navigated).toEqual(['https://x.com/nature_org/status/2102842776207475072']);
        expect(pageHandled).toEqual([]);

        // Links and buttons inside the post keep working as before
        click('hashtag');
        click('like');
        expect(navigated.length).toBe(1);
        expect(pageHandled).toEqual(['hashtag', 'like']);
    });

    it("closes the login card through its own close button", async function () {
        load(`<div data-engagement-modal="true">
            <button id="close" type="button" aria-label="Close"><svg data-icon="icon-close-md"></svg></button>
            <h2>Don't miss what's happening</h2><a href="/i/jf/onboarding/web?mode=login">Log in</a></div>`);
        let clicked = false;
        document.getElementById('close').addEventListener('click', () => clicked = true);
        await checkForLogins();
        expect(clicked).toBe(true);
    });
});

describe("Threads", function () {
    // Markup trimmed from the live logged-out pages (class names, svg paths and styles removed).
    const signupDialog = `
        <div aria-modal="true" role="dialog" id="signup"><div class="backdrop"></div><div><div><div aria-hidden="false">
            <div><svg aria-label="Like" role="img" viewBox="0 0 41 40"><title>Like</title></svg></div>
            <div><span dir="auto">Like this? You’ll love Threads.</span></div>
            <div><span dir="auto">Sign up to like, reply and more.</span></div>
            <div role="button" tabindex="0"><i data-visualcompletion="css-img" aria-label="Instagram" role="img"></i>
                <div><span dir="auto">Continue with Instagram</span></div>
                <div><span><svg role="img" title="Log in"><title>Log in</title></svg></span></div></div>
        </div></div></div></div>`;
    // Mobile variant of the same modal: it has a close button and a "Log in with username instead" link.
    const mobileSignupDialog = `
        <div aria-modal="true" role="dialog" id="signup"><div><div><div aria-hidden="false"><div>
            <div role="button" tabindex="0" id="close"><div><svg role="img" title="Close button"><title>Close button</title></svg></div></div>
            <div><div aria-label="Threads" role="img"><svg aria-label="Threads" role="img"></svg></div><span dir="auto">Like this? You’ll love Threads.</span></div>
            <div data-visualcompletion="ignore"><div aria-label="Open Threads" role="button" tabindex="0" id="open"><i data-visualcompletion="css-img" aria-label="Threads" role="img"></i><span dir="auto">Open Threads</span></div></div>
            <div role="button" tabindex="0" id="instagram"><i data-visualcompletion="css-img" aria-label="Instagram" role="img"></i><span dir="auto">Continue with Instagram</span></div>
            <div><span dir="auto"><a href="/login?show_choice_screen=false&amp;variant=username" role="link">Log in with username instead</a></span></div>
        </div></div></div></div></div>`;
    const appUpsellDialog = (withClose) => `
        <div aria-modal="true" role="dialog" id="upsell"><div class="backdrop"></div><div><div><div aria-hidden="false">
            ${withClose ? '<div><div role="button" tabindex="0" id="close"><span><svg role="img" title="Fermer"><title>Fermer</title></svg></span></div></div>' : ''}
            <div><div><div><i data-visualcompletion="css-img" style="background-image: url(https://static.cdninstagram.com/rsrc.php/x.webp)"></i></div>
                <span dir="auto">Publiez un thread sur Threads</span><span dir="auto">Il y a encore plus de choses à faire dans l’application.</span></div>
                <div><div data-visualcompletion="ignore"><div role="button" tabindex="0" id="open"><div>Ouvrir Threads</div></div></div></div></div>
        </div></div></div></div>`;
    const cookieDialog = `
        <div aria-modal="true" role="dialog" id="cookies"><div></div><div><div><div aria-hidden="false">
            <span dir="auto">Allow the use of cookies from Threads by Instagram on this browser?</span>
            <span dir="auto">See our <a href="https://help.instagram.com/1896641480634370/" role="link">Cookies Policy</a>.</span>
            <div role="button" tabindex="0"><div>Learn more</div></div>
            <div role="button" tabindex="0"><div><svg role="img" title="Learn more"><title>Learn more</title></svg></div></div>
            <div role="button" tabindex="0" id="allow"><div>Allow all cookies</div></div>
            <div role="button" tabindex="0" id="decline"><div>Decline optional cookies</div></div>
        </div></div></div></div>`;
    const mediaViewer = `
        <div aria-modal="true" role="dialog" id="viewer"><div><div role="dialog" data-pressable-container="true">
            <div><div role="button" tabindex="0" id="viewerClose"><span><svg role="img" title="Close"><title>Close</title></svg></span></div></div>
            <div><img alt="" src="https://scontent.cdninstagram.com/a.jpg"><img alt="" src="https://scontent.cdninstagram.com/b.jpg"></div>
            <div><div aria-disabled="true" role="button" tabindex="-1"><svg role="img" title="Back"><title>Back</title></svg></div></div>
            <div><div role="button" tabindex="0"><svg role="img" title="Continue"><title>Continue</title></svg></div></div>
        </div></div></div>`;
    const page = `<div id="barcelona-page-layout"><div role="main"><div><a href="/@zuck/post/DfihFPxkaZ1">post</a> Some post text</div></div></div>`;

    beforeEach(() => {
        const dom = new JSDOM("<!doctype html><html><body></body></html>", {url: "https://www.threads.com/@zuck"});
        global.window = dom.window;
        global.document = dom.window.document;
        Object.defineProperty(global, 'navigator', {value: dom.window.navigator, configurable: true, writable: true});
        global.browser = {
            storage: {local: new Dictionary()},
            runtime: {
                sendMessage: function (data, callback) {
                    if (data.message === "is_active_tab") callback({isActiveTab: true});
                }
            }
        };
    });

    afterEach(() => {
        global.window.close();
        delete global.window;
        delete global.document;
        delete global.navigator;
    });

    function load(htmlString) {
        const doc = new window.DOMParser().parseFromString(htmlString, 'text/html');
        while (doc.body.firstChild) document.body.appendChild(doc.body.firstChild);
    }

    function wrapInLayer(html) {
        // The layer the page creates for a modal: its backdrop, the dialog, and empty placeholders.
        return `<div class="layer"><div><div><div class="backdrop" style="position: fixed;"></div><div><div>${html}</div></div><div><div></div></div></div></div><div></div></div>`;
    }

    it("recognises the sign-up and app-upsell dialogs but not the cookie dialog nor the media viewer", function () {
        load(page + wrapInLayer(cookieDialog) + wrapInLayer(mediaViewer) + wrapInLayer(signupDialog) + wrapInLayer(appUpsellDialog(false)));
        expect(getThreadsLoginDialogs().map(d => d.id)).toEqual(['signup', 'upsell']);
        document.getElementById('signup').remove();
        load(wrapInLayer(mobileSignupDialog));
        expect(getThreadsLoginDialogs().map(d => d.id)).toEqual(['upsell', 'signup']);
    });

    it("finds the icon-only close button", function () {
        load(mobileSignupDialog + appUpsellDialog(true).replace('id="close"', 'id="close2"'));
        expect(getThreadsDialogCloseButton(document.getElementById('signup')).id).toBe('close');
        expect(getThreadsDialogCloseButton(document.getElementById('upsell')).id).toBe('close2');
        document.body.innerHTML = '';
        load(signupDialog + mediaViewer);
        expect(getThreadsDialogCloseButton(document.getElementById('signup'))).toBeNull();
        expect(getThreadsDialogCloseButton(document.getElementById('viewer')).id).toBe('viewerClose');
    });

    it("closes the mobile app upsell through its close button", async function () {
        load(page + wrapInLayer(appUpsellDialog(true)));
        let clicked = [];
        document.getElementById('close').addEventListener('click', () => clicked.push('close'));
        document.getElementById('open').addEventListener('click', () => clicked.push('open'));
        await checkForLogins();
        expect(clicked).toEqual(['close']);
    });

    it("closes the desktop sign-up modal with the Escape key", async function () {
        load(page + wrapInLayer(signupDialog));
        let keys = [], clicked = [];
        document.addEventListener('keydown', e => {
            keys.push(e.key);
            document.getElementById('signup').remove();
        });
        document.addEventListener('click', e => clicked.push(e.target));
        await checkForLogins();
        expect(keys).toEqual(['Escape']);
        expect(clicked).toEqual([]);
        expect(document.getElementById('signup')).toBeNull();
        expect(document.querySelector('[role="main"]')).not.toBeNull();
    });

    it("hides the app upsell that cannot be closed and unfreezes the page behind it", async function () {
        // While the modal is up, the page container is a fixed, viewport-sized box scrolled internally.
        load(`<div id="wrapper" style="position: fixed; left: 0px;" aria-hidden="true">${page}</div>` + wrapInLayer(appUpsellDialog(false)));
        const wrapper = document.getElementById('wrapper');
        Object.defineProperty(wrapper, 'scrollHeight', {value: 8896});
        Object.defineProperty(wrapper, 'clientHeight', {value: 814});
        wrapper.scrollTop = 600;
        let scrolledTo = [], keys = [];
        window.scrollTo = (x, y) => scrolledTo.push(y);
        document.addEventListener('keydown', e => keys.push(e.key));

        await checkForLogins();
        const upsell = document.getElementById('upsell');
        const backdrop = document.querySelector('.backdrop');
        expect(upsell.style.display).toBe('none');
        // The backdrop would otherwise keep the page dimmed and swallow the clicks
        expect(backdrop.style.display).toBe('none');
        expect(keys).toEqual([]);
        expect(wrapper.style.position).toBe('relative');
        expect(wrapper.style.getPropertyPriority('position')).toBe('important');
        expect(scrolledTo).toEqual([600]);
        expect(wrapper.hasAttribute('aria-hidden')).toBe(false);
        expect(document.querySelector('[role="main"]').textContent).toContain('Some post text');

        // Hidden dialogs are not handled again
        await checkForLogins();
        expect(getThreadsLoginDialogs()).toEqual([]);

        // Once the page drops the dialog itself, it gets back control of its container
        upsell.remove();
        await checkForLogins();
        expect(backdrop.style.display).toBe('');
        expect(wrapper.style.position).toBe('fixed');
        expect(wrapper.style.left).toBe('0px');
    });

    it("hides a sign-up modal that does not close on Escape", async function () {
        load(page + wrapInLayer(signupDialog));
        let keys = [];
        document.addEventListener('keydown', e => keys.push(e.key));
        for (let i = 0; i < 6; i++) {
            expect(document.getElementById('signup').style.display).toBe('');
            await checkForLogins();
        }
        expect(keys.length).toBe(5);
        expect(document.getElementById('signup').style.display).toBe('none');
        expect(document.querySelector('.backdrop').style.display).toBe('none');
        expect(document.querySelector('[role="main"]')).not.toBeNull();
    });

    it("leaves the cookie dialog, the media viewer and menus alone", async function () {
        load(page + wrapInLayer(cookieDialog) + wrapInLayer(mediaViewer) +
            '<div role="menu"><div role="menuitem">Copy link</div></div>');
        let events = [];
        for (let type of ['click', 'keydown']) document.addEventListener(type, e => events.push(type), true);
        for (let i = 0; i < 8; i++) await checkForLogins();
        expect(events).toEqual([]);
        for (let id of ['cookies', 'viewer']) expect(document.getElementById(id)).not.toBeNull();
        for (let backdrop of document.querySelectorAll('.backdrop')) expect(backdrop.style.display).toBe('');
        expect(document.querySelector('[role="menu"]')).not.toBeNull();
    });

    it("does nothing when disabled in the options", async function () {
        // The Dictionary mock hands a Map to the callback, which readStorage cannot index, so stub the read.
        browser.storage.local.get = (keys, callback) => callback({threadsWanted: false});
        load(page + wrapInLayer(appUpsellDialog(true)));
        let clicked = false;
        document.getElementById('close').addEventListener('click', () => clicked = true);
        await checkForLogins();
        expect(clicked).toBe(false);
    });
});
