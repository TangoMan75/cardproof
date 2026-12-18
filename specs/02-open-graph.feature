@open-graph
Feature: Open Graph metadata
  Open Graph properties describe how a page should appear when shared on social platforms.
  The extension reads og: properties, groups structured image properties, and reports missing core properties.

  Background:
    Given the extension is scanning the active page

  Scenario: Core Open Graph properties
    Given the page head contains:
      """html
      <meta property="og:title" content="Example Article Title">
      <meta property="og:type" content="article">
      <meta property="og:url" content="https://example.com/articles/example">
      <meta property="og:description" content="A concise summary.">
      <meta property="og:site_name" content="Example Site">
      <meta property="og:locale" content="en_US">
      """
    When the extension extracts Open Graph metadata
    Then the title is "Example Article Title"
    And the type is "article"
    And the URL is "https://example.com/articles/example"
    And the description is "A concise summary."
    And the site name is "Example Site"
    And the locale is "en_US"

  Scenario: Structured image properties belong to one image
    Given the page URL is "https://example.com/articles/example"
    And the page head contains:
      """html
      <meta property="og:image" content="/images/cover.jpg">
      <meta property="og:image:width" content="1200">
      <meta property="og:image:height" content="630">
      <meta property="og:image:alt" content="Cover image">
      <meta property="og:image:type" content="image/jpeg">
      """
    When the extension extracts Open Graph metadata
    Then the section reports one image
    And the image URL is "https://example.com/images/cover.jpg"
    And the image width is 1200
    And the image height is 630
    And the image alt text is "Cover image"
    And the image MIME type is "image/jpeg"

  Scenario: Multiple images keep their own sub-properties
    Given the page URL is "https://example.com/articles/example"
    And the page head contains:
      """html
      <meta property="og:image" content="/images/first.jpg">
      <meta property="og:image:alt" content="First image">
      <meta property="og:image" content="/images/second.jpg">
      <meta property="og:image:width" content="600">
      """
    When the extension extracts Open Graph metadata
    Then the section reports two images in document order
    And the first image has alt text "First image" and no width
    And the second image has width 600 and no alt text

  Scenario: Secure image URL is reported next to the plain URL
    Given the page head contains:
      """html
      <meta property="og:image" content="http://cdn.example.com/cover.jpg">
      <meta property="og:image:secure_url" content="https://cdn.example.com/cover.jpg">
      """
    When the extension extracts Open Graph metadata
    Then the image URL is "http://cdn.example.com/cover.jpg"
    And the image secure URL is "https://cdn.example.com/cover.jpg"

  Scenario: Relative Open Graph URLs are resolved
    Given the page URL is "https://example.com/articles/1"
    And the page head contains:
      """html
      <meta property="og:url" content="/articles/1">
      <meta property="og:image" content="images/cover.jpg">
      """
    When the extension extracts Open Graph metadata
    Then the URL is "https://example.com/articles/1"
    And the image URL is "https://example.com/articles/images/cover.jpg"

  Scenario: Standard HTML values fill missing Open Graph fields
    Given the page has no og:title or og:description tag
    And the page has title "HTML Title"
    And the page has meta description "HTML description"
    When the extension extracts Open Graph metadata
    Then the Open Graph title is "HTML Title" marked as a fallback from the HTML title
    And the Open Graph description is "HTML description" marked as a fallback from the HTML description

  Scenario: Missing core properties are reported
    Given the page declares only og:title as "Example Article Title"
    When the extension extracts Open Graph metadata
    Then the section warns that og:type, og:image, and og:url are missing
    And the declared title is still displayed

  Scenario: Unrecognized Open Graph type
    Given the page declares og:type as "custom_type"
    When the extension extracts Open Graph metadata
    Then the type is "custom_type"
    And the section warns that the type is not a recognized Open Graph type

  Scenario: Duplicate scalar properties
    Given the page head contains two og:title tags
    When the extension extracts Open Graph metadata
    Then the first title in document order is reported
    And the section warns that duplicate og:title tags were found

  Scenario: Non-Open Graph meta tags are ignored
    Given the page head contains a meta tag named "description" with content "HTML description"
    When the extension extracts Open Graph metadata
    Then the Open Graph section does not report a declared description
    And the standard HTML section still reports "HTML description"
