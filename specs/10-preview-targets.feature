@previews
@targets
Feature: Target preview contracts
  Each target reads page metadata through its own fallback chain.
  Exact dimensions, colors, typography, and truncation limits come from the target's design pack, not from this feature.

  Background:
    Given the page URL is "https://example.com/articles/example"

  Scenario Outline: Title and description priority per target
    Given the page declares title "HTML Title"
    And the page declares og:title "OG Title"
    And the page declares twitter:title "Twitter Title"
    And the page declares meta description "HTML description"
    And the page declares og:description "OG description"
    And the page declares twitter:description "Twitter description"
    When the user selects the "<target>" tab
    Then the preview title is "<title>"
    And the preview description is "<description>"

    Examples:
      | target   | title         | description         |
      | Google   | HTML Title    | HTML description    |
      | Facebook | OG Title      | OG description      |
      | X        | Twitter Title | Twitter description |
      | LinkedIn | OG Title      | OG description      |
      | WhatsApp | OG Title      | OG description      |
      | Discord  | OG Title      | OG description      |
      | Slack    | OG Title      | OG description      |

  Scenario: Google search result
    Given the page head contains:
      """html
      <title>Example Article Title</title>
      <meta name="description" content="A concise summary.">
      <link rel="canonical" href="https://example.com/articles/example">
      <link rel="icon" href="/favicon.ico">
      <meta property="og:site_name" content="Example Site">
      """
    When the user selects the Google tab
    Then the preview shows the favicon
    And the site name is "Example Site"
    And the breadcrumb is "example.com › articles › example"
    And the title is "Example Article Title"
    And the description is "A concise summary."
    And no social card image is shown

  Scenario: Google uses structured data for the site name
    Given the page has no og:site_name
    And the page contains a WebSite entity with name "Structured Site"
    When the user selects the Google tab
    Then the site name is "Structured Site"

  Scenario: Google falls back to Open Graph when the title is missing
    Given the page has no title element
    And the page declares og:title "OG Title"
    When the user selects the Google tab
    Then the preview title is "OG Title"
    And developer mode marks the title as a fallback from og:title

  Scenario: Facebook link card
    Given the page head contains:
      """html
      <meta property="og:title" content="OG Title">
      <meta property="og:description" content="OG description">
      <meta property="og:image" content="/images/cover.jpg">
      <meta property="og:url" content="https://example.com/articles/example">
      <meta property="og:site_name" content="Example Site">
      """
    When the user selects the Facebook tab
    Then the domain label is "EXAMPLE.COM"
    And the title is "OG Title"
    And the description is "OG description"
    And the image is "https://example.com/images/cover.jpg"
    And the image uses a 1.91:1 box
    And no Twitter handle is shown

  Scenario: Facebook ignores Twitter-only metadata when Open Graph is absent
    Given the page has no Open Graph tags
    And the page declares title "HTML Title"
    And the page declares meta description "HTML description"
    And the page declares twitter:image "/images/twitter.jpg"
    When the user selects the Facebook tab
    Then the title is "HTML Title"
    And the description is "HTML description"
    And the image is absent

  Scenario Outline: X card layouts
    Given the page declares twitter:card "<card>"
    And the page declares twitter:title "Example Title"
    And the page declares twitter:description "Example description"
    And the page declares twitter:image "/images/cover.jpg"
    When the user selects the X tab
    Then the preview uses the "<layout>" layout
    And the image box is "<imageBox>"

    Examples:
      | card                | layout               | imageBox                |
      | summary             | horizontal thumbnail | 1:1 thumbnail           |
      | summary_large_image | full-width image     | 1.91:1 full-width image |
      | player              | player chrome        | 16:9 player surface     |

  Scenario: X player card does not load the player
    Given the page declares twitter:card "player"
    And the page declares twitter:player "https://example.com/embed/42"
    When the user selects the X tab
    Then the preview shows a player surface and play control
    And the extension sends no request to "https://example.com/embed/42"

  Scenario: X without a card type
    Given the page declares twitter:title "Example Title"
    And the page has no twitter:card
    When the user selects the X tab
    Then the preview shows the plain link state
    And the tab warns that no X card will be generated

  Scenario: LinkedIn link card
    Given the page has complete Open Graph metadata
    When the user selects the LinkedIn tab
    Then the domain label is "example.com"
    And the title and description are shown
    And the image uses a 1.91:1 box

  Scenario: WhatsApp link preview
    Given the page has complete Open Graph metadata
    When the user selects the WhatsApp tab
    Then the preview is a chat bubble
    And it shows the title, description, URL, and a thumbnail on the right

  Scenario: Discord embed
    Given the page has complete Open Graph metadata
    When the user selects the Discord tab
    Then the preview is an embed with an accent rule
    And it shows the site name "Example Site"
    And the title is a link
    And the description and image are shown
    And the footer shows "example.com"

  Scenario: Slack unfurl
    Given the page has complete Open Graph metadata
    When the user selects the Slack tab
    Then the preview is an unfurl block with a left rule
    And it shows the site name "Example Site"
    And it shows the title, description, image, and favicon

  Scenario: Every target has a no-image variant
    Given the page declares no image metadata
    When the user selects each target tab
    Then each preview uses its design pack's no-image layout
    And no broken image icon is shown

  Scenario: Every target truncates long text
    Given the page title and description are longer than every target's limit
    When the user selects each target tab
    Then each preview clamps the text to its design pack's limits
    And the full values remain available in the Metadata tab

  Scenario: Metadata strings are displayed as text
    Given the page declares og:title "<b>Bold</b> & <script>alert(1)</script>"
    When the user selects a target tab
    Then the preview shows the literal string
    And no markup is rendered as HTML
    And no script is executed

  Scenario: Unicode text is preserved
    Given the page title is "Café 東京 مرحبا"
    When the user selects each target tab
    Then each preview renders the title without mojibake
    And any fallback font is declared by the target design pack
