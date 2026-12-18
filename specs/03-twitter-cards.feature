@twitter-cards
Feature: Twitter Card metadata
  Twitter Card tags customize how a page appears in posts on X.
  The extension reads twitter: tags, validates the card type, and applies the documented fallback order.

  Background:
    Given the extension is scanning the active page

  Scenario: Summary card
    Given the page URL is "https://example.com/articles/example"
    And the page head contains:
      """html
      <meta name="twitter:card" content="summary">
      <meta name="twitter:title" content="Example Title">
      <meta name="twitter:description" content="A concise summary.">
      <meta name="twitter:image" content="/images/square.jpg">
      <meta name="twitter:image:alt" content="Example image">
      <meta name="twitter:site" content="@example">
      <meta name="twitter:creator" content="@jane">
      """
    When the extension extracts Twitter Card metadata
    Then the card type is "summary"
    And the title is "Example Title"
    And the description is "A concise summary."
    And the image URL is "https://example.com/images/square.jpg"
    And the image alt text is "Example image"
    And the site handle is "@example"
    And the creator handle is "@jane"

  Scenario Outline: Recognized card types
    Given the page declares twitter:card as "<card>"
    When the extension extracts Twitter Card metadata
    Then the card type is "<card>"
    And the section reports no card type warning

    Examples:
      | card                |
      | summary             |
      | summary_large_image |
      | player              |
      | app                 |

  Scenario: Player card embed details
    Given the page declares:
      """html
      <meta name="twitter:card" content="player">
      <meta name="twitter:player" content="https://example.com/embed/42">
      <meta name="twitter:player:width" content="1280">
      <meta name="twitter:player:height" content="720">
      """
    When the extension extracts Twitter Card metadata
    Then the card type is "player"
    And the player URL is "https://example.com/embed/42"
    And the player width is 1280
    And the player height is 720

  Scenario: Open Graph values fill missing Twitter fields
    Given the page URL is "https://example.com/articles/example"
    And the page has no twitter:title, twitter:description, or twitter:image tag
    And the page head contains:
      """html
      <meta property="og:title" content="OG Title">
      <meta property="og:description" content="OG Description">
      <meta property="og:image" content="/images/og.jpg">
      """
    When the extension extracts Twitter Card metadata
    Then the Twitter title is "OG Title" marked as a fallback from og:title
    And the Twitter description is "OG Description" marked as a fallback from og:description
    And the Twitter image is "https://example.com/images/og.jpg" marked as a fallback from og:image

  Scenario: Standard HTML values fill missing Twitter fields
    Given the page has no twitter tags and no Open Graph tags
    And the page has title "HTML Title"
    And the page has meta description "HTML description"
    When the extension extracts Twitter Card metadata
    Then the Twitter title is "HTML Title" marked as a fallback from the HTML title
    And the Twitter description is "HTML description" marked as a fallback from the HTML description
    And the Twitter image is reported as missing

  Scenario: Missing card type
    Given the page declares twitter:title as "Example Title"
    And the page does not declare twitter:card
    When the extension extracts Twitter Card metadata
    Then the card type is reported as missing
    And the section warns that twitter:card is required
    And the declared title is still displayed

  Scenario: Unrecognized card type
    Given the page declares twitter:card as "hero"
    When the extension extracts Twitter Card metadata
    Then the card type is "hero"
    And the section warns that "hero" is not a recognized Twitter Card type

  Scenario: Duplicate Twitter tags
    Given the page head contains two twitter:title tags
    When the extension extracts Twitter Card metadata
    Then the first title in document order is reported
    And the section warns that duplicate twitter:title tags were found
