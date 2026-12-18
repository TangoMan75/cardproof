@schema-org
Feature: Schema.org structured data from JSON-LD
  The extension reads script elements of type application/ld+json and reports the entities they describe.
  JSON-LD is parsed as data only. Microdata and RDFa are not part of this specification.

  Background:
    Given the extension is scanning the active page

  Scenario: Single JSON-LD entity
    Given the page contains a JSON-LD block:
      """json
      {
        "@context": "https://schema.org",
        "@type": "Article",
        "headline": "Example Article Title",
        "author": { "@type": "Person", "name": "Jane Doe" },
        "datePublished": "2026-12-12"
      }
      """
    When the extension extracts Schema.org metadata
    Then the section reports one entity
    And the entity type is "Article"
    And the headline is "Example Article Title"
    And the author name is "Jane Doe"
    And the published date is "2026-12-12"
    And the raw JSON of the block is available unchanged

  Scenario: Multiple JSON-LD blocks
    Given the page contains a JSON-LD block for an Article
    And the page contains a JSON-LD block for a BreadcrumbList
    When the extension extracts Schema.org metadata
    Then the section reports two entities in document order
    And the first entity type is "Article"
    And the second entity type is "BreadcrumbList"

  Scenario: Entities inside an @graph
    Given the page contains a JSON-LD block:
      """json
      {
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "Organization", "name": "Example" },
          { "@type": "WebSite", "name": "Example Site" }
        ]
      }
      """
    When the extension extracts Schema.org metadata
    Then the section reports two entities
    And the entity types are "Organization" and "WebSite"

  Scenario: Top-level array of entities
    Given the page contains a JSON-LD block:
      """json
      [
        { "@type": "Person", "name": "Jane Doe" },
        { "@type": "Organization", "name": "Example" }
      ]
      """
    When the extension extracts Schema.org metadata
    Then the section reports two entities
    And the entity types are "Person" and "Organization"

  Scenario: Multiple types on one entity
    Given the page contains a JSON-LD block:
      """json
      {
        "@context": "https://schema.org",
        "@type": ["Article", "NewsArticle"],
        "headline": "Example"
      }
      """
    When the extension extracts Schema.org metadata
    Then the entity lists the types "Article" and "NewsArticle"
    And the primary type is "Article"

  Scenario: Nested author and publisher objects
    Given the page contains a JSON-LD block:
      """json
      {
        "@context": "https://schema.org",
        "@type": "Article",
        "author": {
          "@type": "Person",
          "name": "Jane Doe",
          "url": "https://example.com/authors/jane"
        },
        "publisher": {
          "@type": "Organization",
          "name": "Example",
          "logo": {
            "@type": "ImageObject",
            "url": "/images/logo.png"
          }
        }
      }
      """
    When the extension extracts Schema.org metadata
    Then the author name is "Jane Doe"
    And the author URL is "https://example.com/authors/jane"
    And the publisher name is "Example"
    And the publisher logo URL is resolved against the page URL

  Scenario: Malformed block does not hide valid blocks
    Given the page contains a malformed JSON-LD block
    And the page contains a valid JSON-LD block for an Article
    When the extension extracts Schema.org metadata
    Then the section status is "partial"
    And the section reports a parse error for the malformed block
    And the valid Article entity is still reported

  Scenario: Missing @context
    Given the page contains a JSON-LD block:
      """json
      { "@type": "Person", "name": "Jane Doe" }
      """
    When the extension extracts Schema.org metadata
    Then the entity is parsed
    And the section warns that @context is missing

  Scenario: Unrecognized @context
    Given the page contains a JSON-LD block:
      """json
      {
        "@context": "https://example.com/context",
        "@type": "Person",
        "name": "Jane Doe"
      }
      """
    When the extension extracts Schema.org metadata
    Then the entity is parsed
    And the section warns that @context is not a Schema.org context

  Scenario: Non-JSON-LD scripts are ignored
    Given the page contains a script of type "application/json"
    And the page contains a script of type "text/template"
    When the extension extracts Schema.org metadata
    Then the section reports no JSON-LD blocks

  Scenario: URL-valued fields are resolved
    Given the page URL is "https://example.com/articles/1"
    And the page contains a JSON-LD block:
      """json
      {
        "@context": "https://schema.org",
        "@type": "Article",
        "url": "/articles/1",
        "image": "/images/cover.jpg"
      }
      """
    When the extension extracts Schema.org metadata
    Then the entity URL is "https://example.com/articles/1"
    And the entity image URL is "https://example.com/images/cover.jpg"
