# frozen_string_literal: true

DiscourseArcade::Engine.routes.draw do
  scope "/api", defaults: { format: :json } do
    get "/games" => "arcade#index"
    get "/games/:key" => "arcade#show"
    get "/games/:key/stages" => "arcade#stages"
    post "/games/:key/plays" => "arcade#start"
    delete "/games/:key/scores/:user_id" => "arcade#remove_scores"
    put "/plays/:id" => "arcade#finish"
    put "/plays/:id/stages/:stage" => "arcade#finish_stage"
  end

  get "/" => "arcade#page"
  get "/:key" => "arcade#page"
end

Discourse::Application.routes.draw { mount DiscourseArcade::Engine, at: "/arcade" }
