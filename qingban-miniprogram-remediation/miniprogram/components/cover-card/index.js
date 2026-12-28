Component({
  properties: {
    canWriteActions: { type: Boolean, value: true },
    teacher: {
      type: Object,
      value: {}
    }
  },
  methods: {
    onTapCard() {
      this.triggerEvent('select', { teacherId: this.data.teacher._id });
    },
    onBookTrial() {
      this.triggerEvent('booktrial', { teacherId: this.data.teacher._id });
    },
    onToggleSelection() {
      this.triggerEvent(this.data.teacher.isSelected ? 'clearselection' : 'selectteacher', { teacherId: this.data.teacher._id });
    },
    onToggleFavorite() {
      this.triggerEvent('togglefavorite', {
        teacherId: this.data.teacher._id,
        isFavorite: Boolean(this.data.teacher.isFavorite)
      });
    }
  }
});
