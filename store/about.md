Access social media websites without logging in, by removing login popups, bypassing other banners, etc.

**Currently supported websites:**

- LinkedIn
- Instagram
- Facebook
- X (Twitter)
- Threads

Works on both desktop and mobile. Each website can be switched on or off in the add-on's menu.

[Demo video](https://github.com/MartinBraquet/no-login/blob/main/demo/demo.gif)

**How it works:**

A process, running when the current tab is one of the above websites, periodically checks the page content for login elements. When there is one, it behaves in one of two ways:

- If there is a button one can click to close it, it clicks it.
- If there is no button, it removes or hides the HTML element containing the popup / banner, revealing the desired content behind.

On some websites it also replaces actions that would only lead to a login popup, such as opening an Instagram post from a profile or viewing a photo in full size on X.

Please note that the add-on only modifies the HTML webpage content, so it can only reveal and enhance the user interface. That is, it does not apply any trick, if one even reliably exists, to make the website believe that the user is logged in (via dummy accounts, etc.). As a consequence, the add-on is not able to access the features that the websites reserve for logged-in users, such as the older posts of a profile on LinkedIn, X or Threads (those websites only send the most recent ones to logged-out visitors).

**Usage:**

The add-on should work seamlessly upon installation.

[Privacy and Security](https://addons.mozilla.org/addon/no-login/privacy)

Note that the add-on has room for improvement depending on the user needs; see below for the ways to provide feedback.

**Issue / Bug report / Feature request:**

- If you have a GitHub account, open an [issue](https://github.com/MartinBraquet/no-login/issues).
- Otherwise, write your feedback in this [form](https://forms.gle/c87fsmy3tG1MmJaLA).

**Short feedback / comments:**

Please write a review here.

**Example feature requests:**

- Support for additional websites (Quora, Reddit, Google, etc.)

To report bugs, please include enough information to reproduce it on our devices. For instance, you can provide a step-by-step description of the bug, including the visited URLs, localization and language (aka locale, such as *en_US*), etc.
