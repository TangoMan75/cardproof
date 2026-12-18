@previews
@ui
Feature: Target preview tabs
  The popup renders one card per preview target from the page metadata and the target's installed design pack.
  Previews are generated locally. The extension never embeds or requests a target platform to render a card.

  Background:
    Given the extension has access to all HTTP and HTTPS sites
    And a web page is open in the active tab
    And the user opens the extension popup

  Scenario: Default tab set
    Given developer mode is disabled
    Then the tab bar shows "Google", "Facebook", "X", "LinkedIn", "WhatsApp", "Discord", "Slack", and "Metadata" in that order
    And the Google tab is selected by default
    And the Metadata tab contains the standard metadata sections

  Scenario: Developer mode adds the Design Lab tab
    When the user enables developer mode
    Then the Design Lab tab appears after the Metadata tab
    When the user disables developer mode
    Then the Design Lab tab is removed

  Scenario: Selecting a target tab
    When the user selects the Facebook tab
    Then the Facebook preview is shown
    And no other target preview is shown
    And the selected tab exposes its selected state to assistive technology

  Scenario: Tabs support keyboard navigation
    Given focus is on the tab bar
    When the user presses the Right Arrow key
    Then the next tab becomes selected
    And its preview is shown
    When the user presses the Left Arrow key
    Then the previous tab becomes selected
    And pressing Home selects the first tab
    And pressing End selects the last tab

  Scenario: Last selected tab is restored
    Given the user selected the X tab and closed the popup
    When the user opens the popup on another page
    Then the X tab is selected

  Scenario: Previews use the page's resolved metadata
    Given the page declares Open Graph, Twitter Card, and standard HTML metadata
    When the user selects a target tab
    Then the preview uses that target's documented fallback chain
    And values borrowed from another standard are displayed as the target would display them

  Scenario: Missing metadata is shown honestly
    Given the page has no title, description, image, or URL metadata
    When the user selects a target tab
    Then the preview does not invent a title, description, image, or URL
    And the target's empty or partial card state is shown
    And the tab lists the fields the target expects but did not receive

  Scenario: Long values are truncated like the target
    Given the page title and description exceed the selected target's limits
    When the user selects that target tab
    Then each text block is clamped to the target's line limit
    And overflow is rendered with the target's truncation style
    And the full values remain available in the Metadata tab

  Scenario: Image aspect ratio and crop
    Given the page image is 1600 by 900
    When the user selects a target tab that uses a 1.91:1 card image
    Then the image is displayed in a 1.91:1 box
    And the image is cropped without distortion
    And the crop is centered by default

  Scenario: Image cannot be loaded
    Given the page image URL fails to load
    When the preview is rendered
    Then the preview shows the target's no-image variant
    And no broken image icon or layout shift is visible

  Scenario: Card width is fixed by the target design pack
    Then each card renders at the width declared by its target design pack
    And the preview is scaled to fit the popup without reflowing the card

  Scenario: Previews are rendered locally
    When the user visits every target tab
    Then the extension sends no request to Google, Facebook, X, LinkedIn, WhatsApp, Discord, or Slack
    And no target page is embedded in an iframe
    And each preview is generated from page metadata and the installed design pack

  Scenario: Page images are fetched privately
    Given a preview displays an image declared by the page
    When the image is loaded
    Then the extension requests only that image URL
    And the request omits credentials and the referrer
    And a blocked image falls back to the no-image variant

  Scenario: Preview fonts and decorative assets are resolved from the pack
    When a preview is rendered
    Then fonts come from the pack's declared font stack
    And decorative assets come from the installed design pack
    And the extension requests no font CDN or target platform asset

  Scenario: Preview styles are isolated
    Given the page declares CSS selectors that match generic card elements
    When a preview is rendered
    Then the page CSS does not affect the preview
    And metadata strings cannot inject markup or styles into the preview

  Scenario: Missing design pack
    Given no design pack is installed for a target
    Then its tab shows "Preview unavailable"
    And the Metadata tab remains usable
    And developer mode offers a link to the Design Lab

  Scenario: Preview failure is isolated
    Given one target preview fails to render
    Then that tab shows an error with a retry action
    And the other target previews still render
    And the Metadata tab remains usable

  Scenario: Refresh keeps the selected tab
    Given the user selected the Slack tab
    And the page metadata has changed
    When the user chooses refresh
    Then every preview is re-rendered from the new metadata
    And the Slack tab remains selected
