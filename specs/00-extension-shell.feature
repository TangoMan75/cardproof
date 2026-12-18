@extension
@ui
Feature: Inspecting metadata and previews from the extension popup
  As a user
  I want to see how the active page will appear on search and social platforms
  So that I can verify its metadata and card previews without publishing them first

  Background:
    Given the extension has been granted access to all HTTP and HTTPS sites
    And a web page is open in the active tab

  Scenario: Opening the popup scans the active page
    When the user opens the extension popup
    Then the extension extracts metadata from the active page
    And the popup shows the target preview tabs and the Metadata tab
    And the page is not modified by the scan

  Scenario: Any HTTP or HTTPS page can be inspected
    Given the active tab displays a public, intranet, or local development page served over HTTP or HTTPS
    When the user opens the extension popup
    Then the extension can inspect the page
    And only the active tab is inspected

  Scenario: Metadata tab groups the standards
    Given the page declares Open Graph and Dublin Core metadata
    When the user opens the extension popup
    And the user selects the Metadata tab
    Then the popup shows a separate section for each supported standard
    And collapsing one section does not hide the values of another section

  Scenario: Page without supported metadata
    Given the page contains no supported metadata
    When the user opens the extension popup
    Then every target preview shows its empty state
    And every standard section in the Metadata tab shows an empty state
    And the empty state names the standard and states that no tags were found

  Scenario: Malformed data is isolated to its standard
    Given the page contains malformed Schema.org JSON-LD
    When the user opens the extension popup
    Then the Schema.org section reports a parse error
    And every other standard section still reports its detected values
    And every target preview still renders with the values it can use

  Scenario: Rescanning after the page changes
    Given the popup has already scanned the page
    And the page metadata has changed since that scan
    When the user chooses refresh
    Then the extension scans the active page again
    And the displayed values reflect the current metadata

  Scenario: Copying one standard
    Given the Metadata tab shows detected Open Graph values
    When the user chooses copy for that section
    Then the clipboard contains the normalized Open Graph values as JSON
    And the popup confirms that the section was copied

  Scenario: Copying the complete report
    Given at least one standard has detected values
    When the user chooses copy report
    Then the clipboard contains one JSON object keyed by standard
    And each entry includes the standard status, declared values, fallback values, and warnings

  Scenario: Downloading the complete report
    When the user chooses download report
    Then a JSON file is saved
    And the file name includes the page host and the scan timestamp
    And the file content equals the complete report

  Scenario: Inspecting a restricted page
    Given the active tab displays a browser internal page or the New Tab page
    When the user opens the extension popup
    Then the popup explains that the page cannot be inspected
    And the extension does not inject a script into the page

  Scenario: Closing the popup discards page data
    Given the user has scanned a page and closed the popup
    When the user opens the popup on another page
    Then metadata and previews from the previous page are not displayed
    And only the new scan is shown

  Scenario: Keyboard-only use
    When the user presses Tab in the popup
    Then focus moves through the preview tabs, sections, and actions in visual order
    And every action can be activated with the keyboard
