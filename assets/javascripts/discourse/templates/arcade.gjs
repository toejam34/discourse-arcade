import ArcadeLobby from "../components/arcade-lobby.gjs";

export default <template>
  <ArcadeLobby @games={{@controller.model.games}} />
</template>
