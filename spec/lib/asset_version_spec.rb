# frozen_string_literal: true

# Browsers keep the files of plugins for a year. Unless these versions move
# along with that of the plugin, members keep seeing the old pictures.
describe DiscourseArcade do
  let(:root) { File.expand_path("../..", __dir__) }
  let(:version) { File.read("#{root}/plugin.rb")[/^# version: (\S+)/, 1] }

  it "puts its version in the addresses of all pictures and sounds" do
    script = File.read("#{root}/assets/javascripts/discourse/lib/arcade/asset.js")
    expect(script[/VERSION = "(.+?)"/, 1]).to eq(version)

    styles = File.read("#{root}/assets/stylesheets/arcade.scss")
    addresses = styles.scan(%r{url\("/plugins/discourse-arcade/([^"]+)"\)}).flatten
    expect(addresses).to be_present
    expect(addresses).to all(end_with("?v=#{version}"))
  end
end
