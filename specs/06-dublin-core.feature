@dublin-core
Feature: Dublin Core metadata
  Dublin Core terms catalogue documents, research papers, and archival media.
  The extension reads DC. and DCTERMS. meta tags and preserves repeatable values.

  Background:
    Given the extension is scanning the active page

  Scenario: Core Dublin Core terms
    Given the page head contains:
      """html
      <meta name="DC.title" content="Research Paper Title">
      <meta name="DC.creator" content="Dr. Jane Smith">
      <meta name="DC.date" content="2026-12-12">
      <meta name="DC.description" content="A study of metadata standards.">
      <meta name="DC.subject" content="Metadata">
      <meta name="DC.publisher" content="Example Press">
      <meta name="DC.identifier" content="https://example.com/papers/1">
      """
    When the extension extracts Dublin Core metadata
    Then the title is "Research Paper Title"
    And the creator is "Dr. Jane Smith"
    And the date is "2026-12-12"
    And the description is "A study of metadata standards."
    And the subject is "Metadata"
    And the publisher is "Example Press"
    And the identifier is "https://example.com/papers/1"

  Scenario Outline: Prefix and case variants map to the same term
    Given the page head contains a meta tag named "<name>" with content "Catalogued"
    When the extension extracts Dublin Core metadata
    Then the reported <term> term is "Catalogued"

    Examples:
      | name          | term  |
      | DC.title      | title |
      | dc.Title      | title |
      | DCTERMS.title | title |
      | dcterms.Title | title |

  Scenario: Repeatable values are kept as a list
    Given the page head contains:
      """html
      <meta name="DC.creator" content="Dr. Jane Smith">
      <meta name="DC.creator" content="Dr. John Doe">
      <meta name="DC.subject" content="Metadata">
      <meta name="DC.subject" content="Archives">
      """
    When the extension extracts Dublin Core metadata
    Then the creators are "Dr. Jane Smith" and "Dr. John Doe"
    And the subjects are "Metadata" and "Archives"

  Scenario: Dublin Core and HTML author stay separate
    Given the page head contains:
      """html
      <meta name="author" content="Web Author">
      <meta name="DC.creator" content="Dr. Jane Smith">
      """
    When the extension extracts Dublin Core metadata
    Then the Dublin Core creator is "Dr. Jane Smith"
    And the standard HTML author is "Web Author"

  Scenario: Date value is preserved as declared
    Given the page head contains <meta name="DC.date" content="2026-12-12">
    When the extension extracts Dublin Core metadata
    Then the date is "2026-12-12"
    And the section does not convert the date to another timezone

  Scenario: Unknown Dublin Core terms are preserved
    Given the page head contains <meta name="DC.language" content="en">
    When the extension extracts Dublin Core metadata
    Then the known terms contain no language value
    And the other terms include "language" with value "en"

  Scenario: Page without Dublin Core metadata
    Given the page contains no DC. or DCTERMS. meta tag
    When the extension extracts Dublin Core metadata
    Then the Dublin Core section shows an empty state

  Scenario: Copying Dublin Core values
    Given the page declares a DC.title and two DC.creator values
    When the user chooses copy for the Dublin Core section
    Then the clipboard contains a JSON object
    And the title is a string
    And the creators are an array of two strings
