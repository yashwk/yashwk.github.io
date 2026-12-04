<?xml version="1.0" encoding="utf-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" version="1.0" encoding="UTF-8" indent="yes" />
  <xsl:template match="/">
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title><xsl:value-of select="/rss/channel/title" /> — RSS Feed</title>
        <style>
          :root {
            color-scheme: dark;
          }
          * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
          }
          body {
            background-color: #101215;
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='17.32' height='30' viewBox='0 0 17.32 30'%3E%3Cpath d='M8.66 0V5L0 10V20L8.66 25V30M8.66 5L17.32 10M17.32 20L8.66 25' fill='none' stroke='%23ffffff' stroke-opacity='0.05' stroke-width='0.9' stroke-linecap='square'/%3E%3C/svg%3E");
            background-size: 26px 45px;
            color: #dde2ea;
            font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            line-height: 1.65;
            max-width: 780px;
            margin: 0 auto;
            padding: 3rem 1.25rem 4rem;
          }
          a {
            color: #5aa1f2;
            text-decoration: none;
          }
          a:hover {
            color: #76b1f4;
            text-decoration: underline;
          }
          .topbar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 1rem;
            padding-bottom: 1rem;
            margin-bottom: 2rem;
            border-bottom: 1px solid rgba(255, 255, 255, 0.14);
            font-size: 0.85rem;
          }
          .badge {
            font-size: 0.72rem;
            letter-spacing: 0.06em;
            color: #76b1f4;
            background: rgba(90, 161, 242, 0.13);
            border: 1px solid rgba(90, 161, 242, 0.36);
            padding: 0.18rem 0.5rem;
            border-radius: 4px;
          }
          header {
            margin-bottom: 2rem;
          }
          h1 {
            color: #ffffff;
            font-size: 1.6rem;
            margin-bottom: 0.4rem;
          }
          .subtitle {
            color: #8f96a3;
            font-size: 0.92rem;
            margin-bottom: 1rem;
          }
          .feed-note {
            background: rgba(25, 27, 32, 0.62);
            border: 1px solid rgba(255, 255, 255, 0.14);
            border-radius: 6px;
            padding: 0.75rem 1rem;
            font-size: 0.82rem;
            color: #8f96a3;
          }
          .feed-note code {
            color: #76b1f4;
            word-break: break-all;
          }
          .items {
            display: flex;
            flex-direction: column;
            gap: 1rem;
          }
          .item {
            background: rgba(25, 27, 32, 0.56);
            border: 1px solid rgba(255, 255, 255, 0.14);
            border-radius: 8px;
            padding: 1.15rem 1.3rem;
            transition: border-color 0.18s ease, background-color 0.18s ease;
          }
          .item:hover {
            border-color: rgba(90, 161, 242, 0.45);
            background: rgba(33, 37, 43, 0.68);
          }
          .item-head {
            display: flex;
            justify-content: space-between;
            align-items: baseline;
            flex-wrap: wrap;
            gap: 0.5rem 1rem;
            margin-bottom: 0.4rem;
          }
          .item-title {
            color: #ffffff;
            font-size: 1.02rem;
            font-weight: 600;
          }
          .item-date {
            font-size: 0.78rem;
            color: #646b77;
          }
          .item-desc {
            color: #8f96a3;
            font-size: 0.9rem;
          }
        </style>
      </head>
      <body>
        <nav class="topbar">
          <a href="/">[Yashwanth] &#8592; Back to site</a>
          <span class="badge">RSS 2.0 // FEED</span>
        </nav>
        <header>
          <h1><xsl:value-of select="/rss/channel/title" /></h1>
          <p class="subtitle"><xsl:value-of select="/rss/channel/description" /></p>
          <div class="feed-note">
            Subscribe by pasting <code><xsl:value-of select="/rss/channel/link" />rss.xml</code> into your RSS reader.
          </div>
        </header>
        <main class="items">
          <xsl:for-each select="/rss/channel/item">
            <article class="item">
              <div class="item-head">
                <a class="item-title" href="{link}">
                  <xsl:value-of select="title" />
                </a>
                <span class="item-date">
                  <xsl:value-of select="substring(pubDate, 1, 16)" />
                </span>
              </div>
              <p class="item-desc">
                <xsl:value-of select="description" />
              </p>
            </article>
          </xsl:for-each>
        </main>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
