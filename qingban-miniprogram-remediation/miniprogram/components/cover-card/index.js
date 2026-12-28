Component({
  properties: {
    teacher: {
      type: Object,
      value: {}
    }
  },
  methods: {
    onTapCard() {
      this.triggerEvent('select', { teacherId: this.data.teacher._id });
    },
    onToggleFavorite(e) {
      this.triggerEvent('favorite', { teacherId: this.data.teacher._id, isFavorite: Boolean(this.data.teacher.isFavorite) });
    }
  }
});
